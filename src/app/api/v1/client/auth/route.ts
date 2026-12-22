import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { hashPassword, verifyPassword, dummyVerifyPassword } from "@/lib/auth/password";
import {
  getCurrentClientSession,
  signClientToken,
  setClientSessionCookie,
  clearClientSessionCookie,
  calculateClubTier,
  getNextTierInfo,
  generateCynkoCode,
  generateReferralCode,
} from "@/lib/client/client-auth";
import { getClientIp, rateLimit } from "@/lib/security/rate-limit";
import { sanitizeText } from "@/lib/security/sanitize";
import { sendEmail } from "@/lib/email/mailer";
import {
  verifyGoogleIdToken,
  signClientPinChallenge,
  verifyClientPinChallenge,
  signClientResetChallenge,
  verifyClientResetChallenge,
} from "@/lib/auth/google";

const CLIENT_GPIN_COOKIE = "cynko_client_gpin";
const CLIENT_RESET_COOKIE = "cynko_client_reset";

const registerSchema = z.object({
  action: z.literal("register"),
  name: z.string().min(2, "Ingresa tu nombre").max(80),
  email: z.string().email("Correo electrónico inválido").max(120),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres").max(100),
  phone: z.string().max(30).optional(),
  referralCode: z.string().max(30).optional(),
});

const loginSchema = z.object({
  action: z.literal("login"),
  email: z.string().email("Correo electrónico inválido").max(120),
  password: z.string().min(1, "Ingresa tu contraseña").max(100),
});

const logoutSchema = z.object({
  action: z.literal("logout"),
});

const googleClientSchema = z.object({
  action: z.literal("google"),
  credential: z.string().optional(),
  email: z.string().email("Correo electrónico inválido").optional(),
  pin: z.string().optional(),
  requestPin: z.boolean().optional(),
});

const forgotPasswordClientSchema = z.object({
  action: z.literal("forgot_password"),
  email: z.string().email("Correo electrónico inválido").max(120),
});

const resetPasswordClientSchema = z.object({
  action: z.literal("reset_password"),
  email: z.string().email("Correo electrónico inválido").max(120),
  code: z.string().trim().min(6, "Ingresa el código de 6 dígitos").max(6, "El código debe tener 6 dígitos"),
  newPassword: z.string().min(6, "La nueva contraseña debe tener al menos 6 caracteres").max(100),
});

async function buildClientProfile(clientId: string) {
  const client = await prisma.clientMember.findUnique({
    where: { id: clientId },
    include: {
      venueMemberships: {
        include: {
          tenant: { select: { id: true, name: true, slug: true, logoUrl: true } },
        },
        orderBy: { points: "desc" },
        take: 20,
      },
      pointTransactions: {
        include: {
          tenant: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 25,
      },
      redemptions: {
        include: {
          reward: { select: { id: true, title: true, category: true, pointsCost: true } },
          tenant: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 20,
      },
    },
  });

  if (!client || client.status !== "ACTIVE") return null;

  const referralCount = await prisma.clientMember.count({
    where: { referredById: client.id },
  });

  return {
    id: client.id,
    name: client.name,
    email: client.email,
    phone: client.phone,
    cynkoCode: client.cynkoCode,
    referralCode: client.referralCode,
    globalPoints: client.globalPoints,
    lifetimePoints: client.lifetimePoints,
    tier: client.tier,
    tierProgress: getNextTierInfo(client.lifetimePoints),
    referralCount,
    createdAt: client.createdAt,
    venueMemberships: client.venueMemberships,
    pointTransactions: client.pointTransactions,
    redemptions: client.redemptions,
  };
}

export async function GET() {
  try {
    const session = await getCurrentClientSession();
    if (!session) {
      return NextResponse.json({ authenticated: false, client: null });
    }

    const client = await buildClientProfile(session.sub);
    if (!client) {
      await clearClientSessionCookie();
      return NextResponse.json({ authenticated: false, client: null });
    }

    return NextResponse.json({ authenticated: true, client });
  } catch (error) {
    console.error("[CLIENT_AUTH_GET_ERROR]", error);
    return NextResponse.json({ error: "Error al verificar sesión de cliente" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = rateLimit(`client-auth:ip:${ip}`, 25, 15 * 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Demasiados intentos. Espera unos minutos." },
        { status: 429 }
      );
    }

    const body = await req.json();

    // LOGOUT
    if (body?.action === "logout") {
      logoutSchema.parse(body);
      await clearClientSessionCookie();
      return NextResponse.json({ success: true });
    }

    // LOGIN
    if (body?.action === "login") {
      const parsed = loginSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Datos inválidos" },
          { status: 400 }
        );
      }

      const email = sanitizeText(parsed.data.email).toLowerCase().trim();
      const client = await prisma.clientMember.findUnique({ where: { email } });

      if (!client) {
        await dummyVerifyPassword(parsed.data.password);
        return NextResponse.json({ error: "Correo o contraseña incorrectos" }, { status: 401 });
      }

      if (client.status !== "ACTIVE") {
        return NextResponse.json({ error: "Esta cuenta se encuentra suspendida" }, { status: 403 });
      }

      const valid = await verifyPassword(parsed.data.password, client.passwordHash);
      if (!valid) {
        return NextResponse.json({ error: "Correo o contraseña incorrectos" }, { status: 401 });
      }

      const token = await signClientToken({
        sub: client.id,
        email: client.email,
        name: client.name,
        cynkoCode: client.cynkoCode,
        type: "CLIENT_MEMBER",
      });
      await setClientSessionCookie(token);

      const profile = await buildClientProfile(client.id);
      return NextResponse.json({ success: true, client: profile });
    }

    // REGISTER (Instantáneo + Bono de Bienvenida + Referidos)
    if (body?.action === "register") {
      const parsed = registerSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Datos inválidos" },
          { status: 400 }
        );
      }

      const name = sanitizeText(parsed.data.name).trim();
      const email = sanitizeText(parsed.data.email).toLowerCase().trim();
      const phone = parsed.data.phone ? sanitizeText(parsed.data.phone).trim() : null;
      const rawRef = parsed.data.referralCode
        ? sanitizeText(parsed.data.referralCode).toUpperCase().trim()
        : null;

      const existing = await prisma.clientMember.findUnique({ where: { email } });
      if (existing) {
        return NextResponse.json(
          { error: "Este correo ya tiene una cuenta CYNKO. Inicia sesión en su lugar." },
          { status: 409 }
        );
      }

      // Buscar referidor si ingresó código
      let referrer: { id: string; name: string; lifetimePoints: number } | null = null;
      if (rawRef) {
        referrer = await prisma.clientMember.findUnique({
          where: { referralCode: rawRef },
          select: { id: true, name: true, lifetimePoints: true },
        });
      }

      const passwordHash = await hashPassword(parsed.data.password);
      const welcomePoints = referrer ? 200 : 100; // +100 extra si vino invitado por un amigo

      const newClient = await prisma.$transaction(async (tx) => {
        const created = await tx.clientMember.create({
          data: {
            email,
            passwordHash,
            name,
            phone,
            cynkoCode: generateCynkoCode(),
            referralCode: generateReferralCode(name),
            referredById: referrer?.id || null,
            globalPoints: welcomePoints,
            lifetimePoints: welcomePoints,
            tier: calculateClubTier(welcomePoints),
          },
        });

        await tx.clubPointTransaction.create({
          data: {
            clientId: created.id,
            points: 100,
            type: "WELCOME",
            description: "Bono de bienvenida a CYNKO Club",
          },
        });

        if (referrer) {
          await tx.clubPointTransaction.create({
            data: {
              clientId: created.id,
              points: 100,
              type: "REFERRAL",
              description: `Bono por invitación de ${referrer.name}`,
            },
          });

          const newRefLifetime = referrer.lifetimePoints + 150;
          await tx.clientMember.update({
            where: { id: referrer.id },
            data: {
              globalPoints: { increment: 150 },
              lifetimePoints: { increment: 150 },
              tier: calculateClubTier(newRefLifetime),
            },
          });

          await tx.clubPointTransaction.create({
            data: {
              clientId: referrer.id,
              points: 150,
              type: "REFERRAL",
              description: `Invitaste a ${name} a CYNKO`,
            },
          });
        }

        return created;
      });

      const token = await signClientToken({
        sub: newClient.id,
        email: newClient.email,
        name: newClient.name,
        cynkoCode: newClient.cynkoCode,
        type: "CLIENT_MEMBER",
      });
      await setClientSessionCookie(token);

      const profile = await buildClientProfile(newClient.id);
      return NextResponse.json({
        success: true,
        client: profile,
        welcomeBonus: welcomePoints,
      });
    }

    // GOOGLE / GMAIL LOGIN PARA CLIENTE REGISTRADO
    if (body?.action === "google") {
      const parsed = googleClientSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Datos inválidos" },
          { status: 400 }
        );
      }

      const { credential, email: rawEmail, pin, requestPin } = parsed.data;
      let targetEmail: string | null = null;
      let googleName: string | null = null;
      let isGoogleVerified = false;

      if (credential) {
        const verified = await verifyGoogleIdToken(credential);
        if (!verified.ok) {
          return NextResponse.json({ error: verified.error }, { status: verified.status });
        }
        targetEmail = verified.user.email;
        googleName = verified.user.name;
        isGoogleVerified = true;
      } else if (rawEmail) {
        targetEmail = sanitizeText(rawEmail).toLowerCase().trim();
      }

      if (!targetEmail) {
        return NextResponse.json(
          { error: "Se requiere una credencial de Google o un correo de Gmail." },
          { status: 400 }
        );
      }

      const client = await prisma.clientMember.findUnique({
        where: { email: targetEmail },
      });

      if (!client) {
        return NextResponse.json({
          success: false,
          notRegistered: true,
          email: targetEmail,
          name: googleName,
          message: `El correo ${targetEmail} aún no está registrado en CYNKO. Completa tu registro gratis y luego podrás ingresar con Google.`,
        });
      }

      if (client.status !== "ACTIVE") {
        return NextResponse.json({ error: "Esta cuenta se encuentra suspendida" }, { status: 403 });
      }

      let clearChallengeCookie = false;

      if (!isGoogleVerified) {
        if (requestPin) {
          const randomPin = crypto.randomInt(100000, 999999).toString();
          const challengeJwt = await signClientPinChallenge(client.id, client.email, randomPin);

          const mailResult = await sendEmail({
            to: client.email,
            subject: `🔐 Tu código de acceso CYNKO: ${randomPin}`,
            html: `
              <div style="font-family:sans-serif;background:#09090b;color:#fff;padding:24px;border-radius:16px;max-width:480px;margin:0 auto;">
                <h2 style="color:#fbbf24;margin-top:0;">CYNKO Club</h2>
                <p>Hola <strong>${client.name}</strong>, tu código de acceso rápido con Gmail es:</p>
                <div style="font-size:32px;font-family:monospace;font-weight:bold;letter-spacing:6px;color:#e879f9;background:#18181b;padding:16px;border-radius:12px;text-align:center;margin:20px 0;">
                  ${randomPin}
                </div>
                <p style="font-size:12px;color:#71717a;">Válido por 15 minutos. Si tú no lo solicitaste, ignora este mensaje.</p>
              </div>
            `,
            text: `Hola ${client.name}, tu código de acceso rápido a CYNKO Club es: ${randomPin} (válido por 15 minutos).`,
          });

          if (!mailResult.sent) {
            return NextResponse.json(
              {
                error:
                  mailResult.provider === "none"
                    ? "El envío de correos aún no está configurado en el servidor (Gmail SMTP / Resend)."
                    : `No se pudo enviar el código a tu correo (${mailResult.error || "error de envío"}).`,
              },
              { status: 503 }
            );
          }

          const res = NextResponse.json({
            success: true,
            pinSent: true,
            email: client.email,
            message: `Enviamos un código de 6 dígitos a ${client.email}.`,
          });
          res.cookies.set(CLIENT_GPIN_COOKIE, challengeJwt, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 15 * 60,
          });
          return res;
        }

        if (pin) {
          const challengeToken = req.cookies.get(CLIENT_GPIN_COOKIE)?.value;
          if (!challengeToken) {
            return NextResponse.json(
              { error: "La sesión del código expiró. Solicita un código nuevo." },
              { status: 400 }
            );
          }
          const check = await verifyClientPinChallenge(challengeToken, client.email, pin);
          if (!check.valid || check.clientId !== client.id) {
            return NextResponse.json(
              { error: "Código incorrecto o expirado. Solicita uno nuevo." },
              { status: 400 }
            );
          }
          clearChallengeCookie = true;
        } else {
          return NextResponse.json(
            { error: "Se requiere verificar la credencial de Google o el código de acceso." },
            { status: 400 }
          );
        }
      }

      const token = await signClientToken({
        sub: client.id,
        email: client.email,
        name: client.name,
        cynkoCode: client.cynkoCode,
        type: "CLIENT_MEMBER",
      });
      await setClientSessionCookie(token);

      const profile = await buildClientProfile(client.id);
      const res = NextResponse.json({ success: true, client: profile });
      if (clearChallengeCookie) {
        res.cookies.delete(CLIENT_GPIN_COOKIE);
      }
      return res;
    }

    // FORGOT PASSWORD (Enviar código de 6 dígitos al correo del cliente)
    if (body?.action === "forgot_password") {
      const resetRateLimit = rateLimit(`client-pwd-reset:ip:${ip}`, 6, 15 * 60 * 1000);
      if (!resetRateLimit.success) {
        return NextResponse.json(
          { error: "Demasiadas solicitudes de recuperación. Espera unos minutos." },
          { status: 429 }
        );
      }

      const parsed = forgotPasswordClientSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Correo inválido" },
          { status: 400 }
        );
      }

      const email = sanitizeText(parsed.data.email).toLowerCase().trim();
      const genericResponse = {
        success: true,
        codeSent: true,
        message: "Si ese correo está registrado en CYNKO, recibirás un código de 6 dígitos para restablecer tu contraseña.",
      };

      const client = await prisma.clientMember.findUnique({ where: { email } });
      if (!client || client.status !== "ACTIVE") {
        return NextResponse.json(genericResponse);
      }

      const resetCode = crypto.randomInt(100000, 999999).toString();
      const resetToken = await signClientResetChallenge(
        client.id,
        client.email,
        resetCode,
        client.passwordHash
      );

      const mailResult = await sendEmail({
        to: client.email,
        subject: `🔐 Recupera tu contraseña CYNKO: ${resetCode}`,
        html: `
          <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#09090b;color:#f4f4f5;padding:28px;border-radius:20px;max-width:480px;margin:0 auto;border:1px solid #27272a;">
            <h2 style="color:#fbbf24;margin:0 0 8px 0;">CYNKO Club</h2>
            <p style="font-size:14px;color:#e4e4e7;line-height:1.5;">Hola <strong>${client.name}</strong>, recibimos tu solicitud para restablecer tu contraseña en CYNKO.</p>
            <p style="font-size:13px;color:#a1a1aa;">Ingresa este código de verificación en la app para crear una nueva clave:</p>
            <div style="font-size:32px;font-family:monospace;font-weight:bold;letter-spacing:8px;color:#e879f9;background:#18181b;border:1px solid #3f3f46;padding:16px;border-radius:14px;text-align:center;margin:20px 0;">
              ${resetCode}
            </div>
            <p style="font-size:12px;color:#71717a;margin:0;">Este código es válido por <strong>15 minutos</strong> y de un solo uso. Si no solicitaste el cambio, ignora este mensaje.</p>
          </div>
        `,
        text: `Hola ${client.name}, tu código para restablecer la contraseña de CYNKO es: ${resetCode} (válido por 15 minutos).`,
      });

      if (!mailResult.sent) {
        return NextResponse.json(
          {
            error:
              mailResult.provider === "none"
                ? "El servidor aún no tiene configurado el envío de correos (Gmail SMTP / Resend). También puedes ingresar con Google si usas Gmail."
                : `No se pudo enviar el código de recuperación (${mailResult.error || "error de envío"}).`,
          },
          { status: 503 }
        );
      }

      const res = NextResponse.json(genericResponse);
      res.cookies.set(CLIENT_RESET_COOKIE, resetToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 15 * 60,
      });
      return res;
    }

    // RESET PASSWORD (Validar código de 6 dígitos y actualizar contraseña del cliente)
    if (body?.action === "reset_password") {
      const parsed = resetPasswordClientSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Datos inválidos" },
          { status: 400 }
        );
      }

      const email = sanitizeText(parsed.data.email).toLowerCase().trim();
      const challengeToken = req.cookies.get(CLIENT_RESET_COOKIE)?.value;
      if (!challengeToken) {
        return NextResponse.json(
          { error: "La solicitud de recuperación expiró. Solicita un nuevo código." },
          { status: 400 }
        );
      }

      const client = await prisma.clientMember.findUnique({ where: { email } });
      if (!client || client.status !== "ACTIVE") {
        return NextResponse.json(
          { error: "Código incorrecto o expirado. Solicita uno nuevo." },
          { status: 400 }
        );
      }

      const check = await verifyClientResetChallenge(
        challengeToken,
        email,
        parsed.data.code,
        client.passwordHash
      );
      if (!check.valid || check.clientId !== client.id) {
        return NextResponse.json(
          { error: "Código incorrecto o expirado. Solicita uno nuevo." },
          { status: 400 }
        );
      }

      const newPasswordHash = await hashPassword(parsed.data.newPassword);
      await prisma.clientMember.update({
        where: { id: client.id },
        data: { passwordHash: newPasswordHash },
      });

      const sessionToken = await signClientToken({
        sub: client.id,
        email: client.email,
        name: client.name,
        cynkoCode: client.cynkoCode,
        type: "CLIENT_MEMBER",
      });
      await setClientSessionCookie(sessionToken);

      const profile = await buildClientProfile(client.id);
      const res = NextResponse.json({
        success: true,
        client: profile,
        message: "¡Contraseña actualizada! Ya ingresaste a tu cuenta CYNKO.",
      });
      res.cookies.delete(CLIENT_RESET_COOKIE);
      return res;
    }

    return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  } catch (error) {
    console.error("[CLIENT_AUTH_POST_ERROR]", error);
    return NextResponse.json({ error: "Error procesando autenticación de cliente" }, { status: 500 });
  }
}
