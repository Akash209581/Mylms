import { Award, BookOpen, Bookmark, Briefcase, CalendarDays, CircleCheck, ClipboardList, Code2, Database, FileText, Flame, FolderKanban, GraduationCap, LayoutDashboard, LifeBuoy, ListChecks, NotebookPen, Medal, MessageCircle, Settings, Trophy, Vote } from 'lucide-react'

export const studentNavigation = [
  { label: 'Overview', href: '/dashboard/student', icon: LayoutDashboard },
  { label: 'My Classes', href: '/dashboard/student/classes', icon: CalendarDays },
  { label: 'Assignments', href: '/dashboard/student/assignments', icon: NotebookPen },
  { label: 'Practice', href: '/dashboard/student/practice', icon: ListChecks },
  { label: 'SQL Practice', href: '/dashboard/student/sql', icon: Database },
  { label: 'Class Polls', href: '/dashboard/student/polls', icon: Vote },
  { label: 'Notes', href: '/dashboard/student/notes', icon: FileText },
  { label: 'Project Board', href: '/dashboard/student/projects', icon: FolderKanban },
  { label: 'Jobs', href: '/dashboard/student/jobs', icon: Briefcase },
  { label: 'Practice IDE', href: '/dashboard/student/ide', icon: Code2 },
  { label: 'Exams & Tests', href: '/dashboard/student/exams', icon: ClipboardList },
  { label: 'Grades', href: '/dashboard/student/grades', icon: Medal },
  { label: 'Leaderboard', href: '/dashboard/student/leaderboard', icon: Trophy },
  { label: 'My Learning', href: '/dashboard/student/my-learning', icon: GraduationCap },
  { label: 'Saved courses', href: '/dashboard/student/saved', icon: Bookmark },
  { label: 'Course Catalog', href: '/dashboard/student/courses', icon: BookOpen },
  { label: 'Learning Progress', href: '/dashboard/student/progress', icon: CircleCheck },
  { label: 'Certificates', href: '/dashboard/student/certificates', icon: Award },
  { label: 'Learning Streak', href: '/dashboard/student/streak', icon: Flame },
  { label: 'Discussions', href: '/dashboard/student/forums', icon: MessageCircle },
  { label: 'Support', href: '/dashboard/student/support', icon: LifeBuoy },
  { label: 'Profile & Settings', href: '/dashboard/student/profile', icon: Settings },
]

export function isStudentRouteActive(pathname: string, href: string) {
  return href === '/dashboard/student' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)
}
