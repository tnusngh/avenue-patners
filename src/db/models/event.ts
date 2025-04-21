import { prop, getModelForClass, modelOptions, Ref } from "@typegoose/typegoose";
import { Organizer } from "./organizer";
import { User } from "./user";

export class Ticket {
  @prop({ required: true })
  public ticket_id!: string;

  @prop({ required: true })
  public ticket_name!: string;

  @prop({ required: true, min: 0 })
  public ticket_quantity!: number;

  @prop({ required: true, min: 0 })
  public ticket_price!: number;

  @prop()
  public ticket_start_date?: Date;

  @prop()
  public ticket_end_date?: Date;

  @prop({ default: 1 })
  public min_count?: number;

  @prop()
  public max_count?: number;

  @prop()
  public ticket_description?: string;

  @prop({ default: true })
  public isActive?: boolean;
}

export class EventLineup {
  @prop({ required: true })
  public artist_name!: string;

  @prop()
  public artist_profile_photo?: string;

  @prop()
  public artist_social_link?: string;
}

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Event {
  @prop({ ref: () => Organizer, required: true })
  public organizer_id!: Ref<Organizer>;

  @prop({ required: true })
  public event_name!: string;

  @prop({ required: true, unique: true })
  public event_slug!: string;

  @prop({ required: true, enum: ["ticketed", "rsvp"] })
  public event_type!: string;

  @prop({ required: true })
  public timezone!: string;

  @prop({ required: true })
  public start_date!: Date;

  @prop({ required: true })
  public end_date!: Date;

  @prop()
  public open_time?: string;

  @prop()
  public category?: string;

  @prop()
  public venue_name?: string;

  @prop()
  public venue_address?: string;

  @prop()
  public event_description?: string;

  @prop()
  public event_flyer?: string;

  @prop()
  public refund_policy?: string;

  @prop({ ref: () => User, default: [] })
  public team_members!: Ref<User>[];

  @prop({ type: () => EventLineup, default: [] })
  public event_lineup!: EventLineup[];

  @prop({ type: () => Ticket, default: [] })
  public tickets!: Ticket[];

  @prop()
  public currency?: string;

  @prop()
  public country?: string;

  @prop({ default: false })
  public isLive?: boolean;

  @prop({ default: false })
  public isDeactivated?: boolean;

  @prop({ default: true })
  public isShowAttendee?: boolean;

  @prop({ default: true })
  public isPublic?: boolean;

  @prop({ default: true })
  public isActive?: boolean;
}

export const EventModel = getModelForClass(Event);
