export const ses = new sst.aws.Email("Ses", {
  sender: process.env.AWS_FROM_EMAIL!,
  transform: {
    identity(args) {
      args.emailIdentity = process.env.AWS_FROM_EMAIL!;
    },
  },
});
