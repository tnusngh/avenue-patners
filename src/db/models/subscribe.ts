import { prop, getModelForClass, modelOptions } from "@typegoose/typegoose";

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Subscribe {
  @prop({ required: true, type: () => String })
  public email!: string;
}

export const SubscribeModel = getModelForClass(Subscribe);
