import { prop, getModelForClass, modelOptions, Severity } from "@typegoose/typegoose";

enum Role {
  User = "user",
  Member = "member",
  Organizer = "organizer",
}

@modelOptions({
  schemaOptions: {
    timestamps: true,
  },
  options: {
    allowMixed: Severity.ALLOW,
  },
})
export class User {
  @prop({ type: () => String, trim: true })
  public first_name?: string;

  @prop({ type: () => String, trim: true })
  public last_name?: string;

  @prop({ type: () => String, unique: true })
  public email?: string;

  @prop({ type: () => String, trim: true, required: true })
  public phone_number!: string;

  @prop({
    type: () => String,
    enum: Role,
    default: Role.User,
  })
  public role?: Role;

  @prop({ type: () => Boolean, default: true })
  public isShowInAttendees?: boolean;

  @prop({ type: () => String, trim: true })
  public user_profile_image?: string;

  @prop({ type: () => String, trim: true })
  public stripe_customer_id?: string;
}

export const UserModel = getModelForClass(User);
