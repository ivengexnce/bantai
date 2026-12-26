import { z } from 'zod';

export const PersonalityModeEnum = z.enum(['balanced', 'professional', 'developer', 'academic']);
export const TaskPriorityEnum = z.enum(['low', 'medium', 'high', 'urgent']);
export const TaskStatusEnum = z.enum(['pending', 'in_progress', 'completed', 'cancelled']);

export const UserSexEnum = z.enum(['male', 'female', 'other', 'prefer_not_to_say']);

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password@123',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'qwerty@123',
  'admin123',
  'admin@123',
  'welcome1',
  'welcome@1',
  'letmein1',
  'letmein!',
  'changeme',
  'pass@123',
  'iloveyou',
  'abc12345'
]);

export const StrongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .refine(val => /[A-Z]/.test(val), 'Password must contain at least one uppercase letter')
  .refine(val => /[a-z]/.test(val), 'Password must contain at least one lowercase letter')
  .refine(val => /\d/.test(val), 'Password must contain at least one number')
  .refine(val => /[^A-Za-z0-9]/.test(val), 'Password must contain at least one special character')
  .refine(val => !/(.)\1{4,}/.test(val), 'Password cannot repeat the same character 5 or more times')
  .refine(val => !COMMON_WEAK_PASSWORDS.has(val.toLowerCase()), 'Password is too common; choose a stronger password');

const CaptchaTokenSchema = z.string().trim().min(1).max(4096).optional();

export const SignupRequestSchema = z.object({
  email: z.string().trim().email('Valid email required').max(254, 'Email too long'),
  password: StrongPasswordSchema,
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name too long'),
  username: z.string().trim().min(3, 'Username must be at least 3 characters').max(40, 'Username too long').regex(/^[a-zA-Z0-9_]+$/, 'Alphanumeric and underscores only'),
  phone: z.string().trim().min(7, 'Phone number too short').max(24, 'Phone number too long').regex(/^[+\d\s()-]{7,24}$/, 'Invalid phone format').optional().or(z.literal('')),
  sex: UserSexEnum.optional(),
  address: z.string().trim().max(300, 'Address too long').optional(),
  captchaToken: CaptchaTokenSchema
});

export const UpdateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name too long').optional(),
  phone: z.string().trim().max(24, 'Phone number too long').refine(val => val === '' || /^[+\d\s()-]{7,24}$/.test(val), 'Invalid phone format').optional(),
  sex: UserSexEnum.optional(),
  address: z.string().trim().max(300, 'Address too long').optional()
});

export const LoginRequestSchema = z.object({
  email: z.string().trim().email('Valid email required').max(254, 'Email too long'),
  password: z.string().min(1, 'Password is required').max(72, 'Password too long'),
  captchaToken: CaptchaTokenSchema
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().max(72).optional(),
  newPassword: StrongPasswordSchema
});

export const ForgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email required').max(254),
  captchaToken: CaptchaTokenSchema
});

export const ResetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Valid reset token required').max(256),
  newPassword: StrongPasswordSchema
});

export const MfaVerifyChallengeSchema = z.object({
  challengeToken: z.string().min(10, 'Challenge token required').max(2048),
  code: z.string().trim().min(6, 'Verification code required').max(32)
});

export const MfaCodeSchema = z.object({
  code: z.string().trim().min(6, 'Verification code required').max(32)
});

export const MfaDisableSchema = z.object({
  currentPassword: z.string().max(72).optional(),
  code: z.string().trim().min(6, 'MFA or recovery code required').max(32)
});

export const GoogleAuthRequestSchema = z.object({
  idToken: z.string().min(10, 'Google ID token required').max(4096)
});

export const PhoneSendOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number too short')
    .max(24, 'Phone number too long')
    .regex(/^[+\d\s()-]{7,24}$/, 'Invalid phone format')
});

export const PhoneVerifyOtpSchema = z.object({
  challengeId: z.string().uuid('Valid OTP challenge ID required'),
  phone: z
    .string()
    .trim()
    .min(7, 'Phone number too short')
    .max(24, 'Phone number too long')
    .regex(/^[+\d\s()-]{7,24}$/, 'Invalid phone format'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100, 'Name too long').optional()
});

export const UpdatePreferencesSchema = z.object({
  theme: z.enum(['dark', 'light', 'system']).optional(),
  language: z.enum(['hinglish', 'hindi', 'english']).optional(),
  defaultPersonalityMode: PersonalityModeEnum.optional(),
  voiceSpeed: z.number().min(0.5).max(2.0).optional(),
  voiceGender: z.enum(['male', 'female']).optional(),
  soundEffectsEnabled: z.boolean().optional(),
  proactiveBriefingEnabled: z.boolean().optional()
});

export const UpdateConsentSchema = z.object({
  personalMemoryEnabled: z.boolean().optional(),
  crossUserTrainingOptIn: z.boolean().optional(),
  allowAnalytics: z.boolean().optional()
});

export const CreateConversationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  personalityMode: PersonalityModeEnum.default('balanced'),
  modelId: z.string().trim().min(1).max(64).default('pro')
});

export const UpdateConversationSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  isArchived: z.boolean().optional(),
  isPinned: z.boolean().optional()
});

export const SendMessageRequestSchema = z.object({
  conversationId: z.string().trim().min(1, 'Conversation ID required').max(128),
  content: z.string().trim().min(1, 'Message content cannot be empty').max(16000, 'Message exceeds 16000 characters'),
  personalityMode: PersonalityModeEnum.optional(),
  modelId: z.string().trim().max(64).optional(),
  attachmentIds: z.array(z.string().max(128)).max(10).optional(),
  enableTools: z.boolean().optional(),
  regenerateOfMessageId: z.string().trim().min(1).max(128).optional(),
  extraInstructions: z.string().trim().max(2000).optional()
});

export const MessageFeedbackSchema = z.object({
  messageId: z.string().trim().min(1).max(128),
  rating: z.enum(['up', 'down']),
  reason: z.enum(['inaccurate', 'unhelpful', 'out_of_character', 'hallucination', 'other']).optional(),
  correctionText: z.string().max(1000).optional()
});

export const MessageSignalSchema = z.object({
  messageId: z.string().trim().min(1).max(128),
  signal: z.enum(['copied', 'stop_early'])
});

export const UpsertUserSkillSchema = z.object({
  id: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(1, 'Skill name is required').max(40, 'Skill name must be at most 40 characters'),
  desc: z.string().trim().max(120, 'Description must be at most 120 characters').optional().default(''),
  instruction: z
    .string()
    .trim()
    .min(1, 'Instructions cannot be empty')
    .max(1500, 'Instructions must be at most 1500 characters'),
  enabled: z.boolean().optional().default(true),
  sourceUrl: z
    .string()
    .trim()
    .max(500)
    .refine(val => val === '' || /^https:\/\//i.test(val), 'Source URL must start with https://')
    .optional(),
  builtinKey: z.string().trim().max(64).optional()
});

export const ImportSkillUrlSchema = z.object({
  url: z
    .string()
    .trim()
    .min(8, 'Enter a valid https:// URL')
    .max(500, 'URL too long')
    .refine(val => /^https:\/\//i.test(val), 'Only HTTPS URLs are supported')
});

export const CreateTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title required').max(200),
  description: z.string().max(2000).optional(),
  priority: TaskPriorityEnum.default('medium'),
  dueDate: z.string().max(40).optional(),
  subtasks: z.array(z.object({
    id: z.string().max(128),
    title: z.string().max(200),
    completed: z.boolean()
  })).max(50).optional(),
  tags: z.array(z.string().max(64)).max(20).optional(),
  recurring: z.enum(['none', 'daily', 'weekly', 'monthly']).optional()
});

export const UpdateTaskSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  priority: TaskPriorityEnum.optional(),
  status: TaskStatusEnum.optional(),
  dueDate: z.string().max(40).nullable().optional(),
  subtasks: z.array(z.object({
    id: z.string().max(128),
    title: z.string().max(200),
    completed: z.boolean()
  })).max(50).optional(),
  tags: z.array(z.string().max(64)).max(20).optional(),
  recurring: z.enum(['none', 'daily', 'weekly', 'monthly']).optional()
});

export const CreateReminderSchema = z.object({
  title: z.string().trim().min(1, 'Reminder title required').max(200),
  scheduledTime: z.string().datetime({ message: 'Valid ISO datetime required' }),
  timezone: z.string().trim().min(1).max(64).default('Asia/Kolkata'),
  recurring: z.enum(['none', 'daily', 'weekly', 'monthly']).optional(),
  channel: z.enum(['in_app', 'push', 'both']).default('in_app')
});

export const CreateCalendarEventSchema = z.object({
  title: z.string().trim().min(1, 'Event title required').max(200),
  startTime: z.string().datetime({ message: 'Valid ISO startTime required' }),
  endTime: z.string().datetime({ message: 'Valid ISO endTime required' }),
  description: z.string().max(2000).optional(),
  location: z.string().max(300).optional()
});

export const CreateMemorySchema = z.object({
  key: z.string().trim().min(1, 'Memory key required').max(100),
  category: z.enum(['preference', 'fact', 'project', 'goal', 'instruction']),
  content: z.string().trim().min(1, 'Content required').max(5000),
  confidence: z.number().min(0).max(1).default(1.0),
  sourceConversationId: z.string().max(128).optional()
});

export const UpdateMemorySchema = z.object({
  key: z.string().trim().min(1).max(100).optional(),
  category: z.enum(['preference', 'fact', 'project', 'goal', 'instruction']).optional(),
  content: z.string().trim().min(1).max(5000).optional(),
  confidence: z.number().min(0).max(1).optional(),
  status: z.enum(['active', 'deprecated', 'archived']).optional(),
  missedCues: z.number().int().min(0).max(1000).optional()
});

export const UploadKnowledgeDocSchema = z
  .object({
    filename: z
      .string()
      .trim()
      .min(1, 'Filename required')
      .max(120, 'Filename too long')
      .regex(/^[a-zA-Z0-9._ -]+$/, 'Filename contains unsupported characters')
      .refine(val => !val.includes('..'), 'Invalid path sequence in filename')
      .refine(
        val => /\.(txt|md|markdown|csv|json|log|pdf)$/i.test(val),
        'Only .txt, .md, .csv, .json, .log, and .pdf files are permitted'
      ),
    rawText: z.string().max(500_000, 'Document exceeds 500KB text limit').optional(),
    rawPdfBase64: z.string().max(1_950_000, 'PDF payload exceeds 1.4MB encoded limit').optional(),
    mimeType: z
      .enum(['text/plain', 'text/markdown', 'text/csv', 'application/json', 'application/pdf'])
      .default('text/plain')
  })
  .refine(
    data => Boolean((data.rawText && data.rawText.trim().length > 0) || (data.rawPdfBase64 && data.rawPdfBase64.trim().length > 0)),
    { message: 'Either document text (rawText) or PDF base64 payload (rawPdfBase64) is required.' }
  );

export const QueryKnowledgeSchema = z.object({
  query: z.string().trim().min(1, 'Search query required').max(1000),
  topK: z.number().int().min(1).max(20).default(3)
});

export const CreateAgentPlanSchema = z.object({
  goal: z.string().trim().min(1, 'Goal is required').max(2000),
  conversationId: z.string().trim().min(1).max(128).optional()
});

export const ToolApprovalSchema = z.object({
  planId: z.string().trim().min(1).max(128),
  stepIndex: z.number().int().min(0).max(50),
  approved: z.boolean(),
  modifiedParameters: z.record(z.unknown()).optional(),
  totpCode: z.string().trim().min(6).max(32).optional()
});

export const PromoteAdapterSchema = z.object({
  version: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9._-]+$/, 'Invalid adapter version tag'),
  force: z.boolean().optional()
});

export const RollbackAdapterSchema = z.object({
  targetVersion: z.string().trim().min(1).max(64).regex(/^[a-zA-Z0-9._-]+$/, 'Invalid adapter version tag').optional()
});
