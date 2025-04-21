import { prop, getModelForClass, modelOptions } from "@typegoose/typegoose";

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Subscribe {
  @prop()
  public email?: string;
}

export const SubscribeModel = getModelForClass(Subscribe);
