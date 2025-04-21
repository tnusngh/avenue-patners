import { prop, getModelForClass, modelOptions, Ref } from "@typegoose/typegoose";
import { User } from "./user";
import { Event } from "./event";

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Saved {
  @prop({ ref: () => User })
  public user_id?: Ref<User>;

  @prop({ ref: () => Event })
  public event_id?: Ref<Event>;
}

export const SavedModel = getModelForClass(Saved);
