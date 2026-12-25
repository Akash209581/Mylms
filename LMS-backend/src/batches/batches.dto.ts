import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsISO8601, IsNotEmpty, IsOptional,
  IsString, IsUrl, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';

const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));

export class BatchDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) name: string;
  /** Only read for super admins; everyone else uses their own college. */
  @IsOptional() @IsInt() collegeId?: number;
  @IsOptional() @IsInt() courseId?: number | null;
  @IsOptional() @IsInt() trainerId?: number | null;
}

export class AddStudentsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsInt({ each: true }) studentIds: number[];
}

export class SessionDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsISO8601() startsAt: string;
  @IsInt() @Min(5) @Max(720) durationMinutes: number;
  @Trim() @ValidateIf((o) => !!o.meetingLink)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  @MaxLength(1000)
  meetingLink?: string | null;
  @IsOptional() @IsIn(['SCHEDULED', 'COMPLETED', 'CANCELLED']) status?: string;
}

export class AttendanceRecordDto {
  @IsInt() studentId: number;
  @IsIn(['PRESENT', 'LATE', 'ABSENT']) status: string;
}

export class AttendanceDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000)
  @ValidateNested({ each: true }) @Type(() => AttendanceRecordDto)
  records: AttendanceRecordDto[];
}

export class PollDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(500) question: string;
  @Transform(({ value }) => (Array.isArray(value) ? value.map((v) => (typeof v === 'string' ? v.trim() : v)) : value))
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(8)
  @IsString({ each: true }) @IsNotEmpty({ each: true }) @MaxLength(200, { each: true })
  options: string[];
  @IsOptional() @IsIn(['DRAFT', 'ACTIVE']) status?: string;
}

export class PollStatusDto {
  @IsIn(['ACTIVE', 'CLOSED']) status: string;
}

export class FeedbackDto {
  @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @Trim() @IsString() @MaxLength(1000) comment?: string;
}

export class VoteDto {
  @IsInt() @Min(0) @Max(7) optionIndex: number;
}
