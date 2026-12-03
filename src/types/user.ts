export type UserRole = 'sadmin' | 'admin' | 'user';
export type UserApprovalStatus = 'pending_approval' | 'approved' | 'rejected';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  emailLower?: string;
  role: UserRole;
  centerId: string;
  centerName: string;
  avatarUrl?: string;
  fcmTokens?: string[];
  authProviders?: string[];
  needsCenterSelection?: boolean;
  hasSeenTour?: boolean;
  emailVerified?: boolean;
  registrationStatus?: 'pending_verification' | 'active';
  verificationExpiresAt?: string;
  approvalStatus?: UserApprovalStatus;
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export function isUserApprovedForCenter(user?: UserProfile | null): boolean {
  if (!user || !user.uid) return false;
  if (user.role === 'sadmin') return true;
  // Legacy accounts without an explicit approvalStatus remain approved
  return user.approvalStatus === undefined || user.approvalStatus === 'approved';
}

export interface AuthState {
  user: UserProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
}
