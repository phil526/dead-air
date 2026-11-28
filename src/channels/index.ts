// The channel list. Only Channel 01 exists; future studios are added here.
import type { ChannelDef } from '../sim/channel';
import { STUDIO_13 } from './studio13';

export const CHANNELS: ChannelDef[] = [STUDIO_13];
export const DEFAULT_CHANNEL = STUDIO_13;
export { STUDIO_13 };
