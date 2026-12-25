import { Transform } from 'class-transformer';
import { IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength, ValidateIf } from 'class-validator';

const Trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
const Url = () => IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Enter a full link starting with https://' });

export class NoteDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsOptional() @Trim() @IsString() @MaxLength(50000) content?: string;
  @Trim() @ValidateIf((o) => !!o.link) @Url() @MaxLength(1000) link?: string;
}

export class JobDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) company: string;
  @IsOptional() @Trim() @IsString() @MaxLength(200) location?: string;
  @Trim() @IsString() @IsNotEmpty() @MaxLength(10000) description: string;
  @Trim() @Url() @MaxLength(1000) applyUrl: string;
  @ValidateIf((o) => !!o.closesAt) @IsISO8601() closesAt?: string | null;
}

export class MessageDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(4000) body: string;
}

export class TicketDto extends MessageDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) subject: string;
}

export class TicketStatusDto {
  @IsIn(['OPEN', 'RESOLVED']) status: string;
}

export class ProjectDto {
  @Trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;
  @IsOptional() @Trim() @IsString() @MaxLength(2000) description?: string;
  @Trim() @ValidateIf((o) => !!o.repoUrl) @Url() @MaxLength(1000) repoUrl?: string;
  @Trim() @ValidateIf((o) => !!o.liveUrl) @Url() @MaxLength(1000) liveUrl?: string;
  @IsIn(['PLANNING', 'BUILDING', 'TESTING', 'DONE']) stage: string;
}
