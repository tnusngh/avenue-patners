import { prop, getModelForClass, modelOptions, Ref } from "@typegoose/typegoose";
import { Organizer } from "./organizer";
import { User } from "./user";

export class Ticket {
  @prop({ required: true, type: () => String })
  public ticket_id!: string;

  @prop({ required: true, type: () => String })
  public ticket_name!: string;

  @prop({ required: true, min: 0, type: () => Number })
  public ticket_quantity!: number;

  @prop({ required: true, min: 0, type: () => Number })
  public ticket_price!: number;

  @prop({ type: () => Date })
  public ticket_start_date?: Date;

  @prop({ type: () => Date })
  public ticket_end_date?: Date;

  @prop({ default: 1, type: () => Number })
  public min_count?: number;

  @prop({ type: () => Number })
  public max_count?: number;

  @prop({ type: () => String })
  public ticket_description?: string;

  @prop({ default: true, type: () => Boolean })
  public isActive?: boolean;
}

export class EventLineup {
  @prop({ required: true, type: () => String })
  public artist_name!: string;

  @prop({ type: () => String })
  public artist_profile_photo?: string;

  @prop({ type: () => String })
  public artist_social_link?: string;
}

@modelOptions({
  schemaOptions: { timestamps: true },
})
export class Event {
  @prop({ ref: () => Organizer, required: true })
  public organizer_id!: Ref<Organizer>;

  @prop({ required: true, unique: true, type: () => String })
  public event_name!: string;

  @prop({ required: true, unique: true, type: () => String })
  public event_slug!: string;

  @prop({ required: true, enum: ["ticketed", "rsvp"], type: () => String })
  public event_type!: string;

  @prop({ required: true, type: () => String })
  public timezone!: string;

  @prop({ required: true, type: () => Date })
  public start_date!: Date;

  @prop({ required: true, type: () => Date })
  public end_date!: Date;

  @prop({ type: () => String })
  public open_time?: string;

  @prop({ type: () => String })
  public category?: string;

  @prop({ type: () => String })
  public venue_name?: string;

  @prop({ type: () => String })
  public venue_address?: string;

  @prop({ type: () => String })
  public event_description?: string;

  @prop({ type: () => String })
  public event_flyer?: string;

  @prop({ type: () => String })
  public refund_policy?: string;

  @prop({ ref: () => User, default: [] })
  public team_members!: Ref<User>[];

  @prop({ type: () => EventLineup, default: [] })
  public event_lineup!: EventLineup[];

  @prop({ type: () => Ticket, default: [] })
  public tickets!: Ticket[];

  @prop({ type: () => String })
  public currency?: string;

  @prop({ type: () => String })
  public country?: string;

  @prop({ default: false, type: () => Boolean })
  public isLive?: boolean;

  @prop({ default: false, type: () => Boolean })
  public isDeactivated?: boolean;

  @prop({ default: true, type: () => Boolean })
  public isShowAttendee?: boolean;

  @prop({ default: true, type: () => Boolean })
  public isPublic?: boolean;

  @prop({ default: true, type: () => Boolean })
  public isActive?: boolean;
}

export const EventModel = getModelForClass(Event);
