import { NgoProfile, User, type NgoProfileDoc, type UserDoc } from '../models';
import type { Id } from '../utils/misc';

/** Everyone in an NGO team, for notifications. */
export async function ngoMemberIds(ngoId: Id | string): Promise<Id[]> {
  const ngo = await NgoProfile.findById(ngoId).select('members.user').lean<NgoProfileDoc>();
  return ngo?.members.map((m) => m.user) ?? [];
}

export async function adminIds(): Promise<Id[]> {
  const admins = await User.find({ role: 'admin', status: 'active' }).select('_id').lean<UserDoc[]>();
  return admins.map((a) => a._id);
}

/** Verified NGOs that work in an area and accept a category. */
export async function verifiedNgosFor(area: Id, category: Id): Promise<NgoProfileDoc[]> {
  return NgoProfile.find({
    verificationStatus: 'verified',
    serviceAreas: area,
    $or: [{ categories: { $size: 0 } }, { categories: category }],
  }).lean<NgoProfileDoc[]>();
}
