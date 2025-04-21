import { prop, getModelForClass, modelOptions, Ref } from "@typegoose/typegoose";
import { User } from "./user";

export class Social {
  @prop()
  public social?: string;

  @prop()
  public link?: string;
}

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Organizer {
  @prop({ required: true })
  public organizer_name!: string;

  @prop()
  public stripe_account_id?: string;

  @prop({ ref: () => User, required: true })
  public user_id!: Ref<User>;

  @prop()
  public organizer_profile_image?: string;

  @prop()
  public organizer_cover_image?: string;

  @prop()
  public organizer_bio?: string;

  @prop({ unique: true })
  public organizer_email?: string;

  @prop()
  public organizer_phone?: string;

  @prop({ required: true, unique: true })
  public organizer_slug!: string;

  @prop()
  public organizer_website?: string;

  @prop({ type: () => Social, default: [] })
  public organizer_socials!: Social[];
}

export const OrganizerModel = getModelForClass(Organizer);
