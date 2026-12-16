import { prisma } from '../lib/prisma.js';
import { sendMail } from '../lib/mailer.js';
import { emitUserNotification } from '../lib/socket.js';

export async function notifyUser(params: {
  userId: string;
  type: string;
  title: string;
  message: string;
  link?: string;
  sendEmail?: boolean;
  emailSubject?: string;
}) {
  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      link: params.link,
    },
  });

  emitUserNotification(params.userId, notification);

  if (params.sendEmail) {
    const user = await prisma.user.findUnique({
      where: { id: params.userId },
      select: { email: true },
    });
    if (user?.email) {
      await sendMail({
        to: user.email,
        subject: params.emailSubject || params.title,
        html: `<div style="font-family:sans-serif;max-width:560px">
          <h2 style="color:#142B49">${params.title}</h2>
          <p>${params.message}</p>
          ${params.link ? `<p><a href="${params.link}" style="color:#16A34A">Open in Sell Your Idea</a></p>` : ''}
        </div>`,
      });
    }
  }

  return notification;
}
