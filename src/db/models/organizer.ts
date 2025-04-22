import { prop, getModelForClass, modelOptions, Ref } from "@typegoose/typegoose";
import { User } from "./user";

export class Social {
  @prop({ type: () => String })
  public social?: string;

  @prop({ type: () => String })
  public link?: string;
}

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Organizer {
  @prop({ required: true, type: () => String })
  public organizer_name!: string;

  @prop({ type: () => String })
  public stripe_account_id?: string;

  @prop({ ref: () => User, required: true })
  public user_id!: Ref<User>;

  @prop({ type: () => String })
  public organizer_profile_image?: string;

  @prop({ type: () => String })
  public organizer_cover_image?: string;

  @prop({ type: () => String })
  public organizer_bio?: string;

  @prop({ unique: true, type: () => String })
  public organizer_email?: string;

  @prop({ type: () => String })
  public organizer_phone?: string;

  @prop({ required: true, unique: true, type: () => String })
  public organizer_slug!: string;

  @prop({ type: () => String })
  public organizer_website?: string;

  @prop({ type: () => [Social], default: [] })
  public organizer_socials!: Social[];
}

export const OrganizerModel = getModelForClass(Organizer);
