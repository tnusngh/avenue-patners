// Create environment-specific SES email identities to avoid conflicts
export const ses = new sst.aws.Email("Ses", {
  sender: process.env.AWS_FROM_EMAIL!,
  transform: {
    identity(args) {
      const stage = $app.stage;

      if (stage === "production") {
        // Use the main email for production
        args.emailIdentity = process.env.AWS_FROM_EMAIL!;
      } else {
        // Use stage-specific email for non-production environments
        const baseEmail = process.env.AWS_FROM_EMAIL!;
        const [localPart, domain] = baseEmail.split("@");
        args.emailIdentity = `${localPart}-${stage}@${domain}`;
      }
    },
  },
});
