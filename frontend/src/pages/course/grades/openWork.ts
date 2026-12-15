/**
 * Location state of an activity page opened from a gradebook cell: the assignment opens that
 * student's work in the grading dialog, the quiz opens the review of that attempt. Read once by
 * TeacherSubmissions / TeacherQuiz and then cleared, so a reload shows the plain page.
 */
export interface OpenWorkState {
  gradeStudentId?: string
  quizAttemptId?: string
}
