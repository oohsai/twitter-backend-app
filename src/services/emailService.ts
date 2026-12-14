import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

const ses = new SESClient({});

export type SendEmailToken = (email: string, token: string) => Promise<void>;

export function sesSender(from: string): SendEmailToken {
  return async (email, token) => {
    await ses.send(
      new SendEmailCommand({
        Destination: { ToAddresses: [email] },
        Source: from,
        Message: {
          Subject: { Charset: "UTF-8", Data: "Your OTP" },
          Body: {
            Text: {
              Charset: "UTF-8",
              Data: `Your OTP is ${token}. It expires in 10 minutes.`,
            },
          },
        },
      })
    );
  };
}
