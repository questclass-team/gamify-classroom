using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Grades.Shared
{
    /// <summary>
    /// Computes the gradebook (SCRUM-48) from the grades of assignments and the counted attempts of quizzes. Nothing is
    /// stored for it, so a grade saved anywhere shows on the next read. The number of queries does not depend on the
    /// number of students or activities.
    /// </summary>
    public sealed class GradebookLoader
    {
        private readonly ICourseRepository _courseRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IQuizRepository _quizRepository;
        private readonly QuizAttemptCloser _attemptCloser;
        private readonly TimeProvider _timeProvider;

        public GradebookLoader(
            ICourseRepository courseRepository,
            IGroupRepository groupRepository,
            IAssignmentRepository assignmentRepository,
            IQuizRepository quizRepository,
            QuizAttemptCloser attemptCloser,
            TimeProvider timeProvider)
        {
            _courseRepository = courseRepository;
            _groupRepository = groupRepository;
            _assignmentRepository = assignmentRepository;
            _quizRepository = quizRepository;
            _attemptCloser = attemptCloser;
            _timeProvider = timeProvider;
        }

        /// <summary>The teacher's gradebook: every current student, hidden activities too.</summary>
        public async Task<GradebookResponse> LoadAsync(Group group, CancellationToken cancellationToken = default)
        {
            var columns = await LoadColumnsAsync(group.Id, withHidden: true, cancellationToken);
            var grades = await LoadGradesAsync(columns.Activities, studentId: null, cancellationToken);
            var students = await _groupRepository.GetStudentsAsync(group.Id, cancellationToken);

            return new GradebookResponse(
                group.Id,
                group.Name,
                columns.Sections,
                students
                    .Select(item => new StudentGradesResponse(
                        item.Student.Id,
                        item.Student.DisplayName,
                        item.Student.Login,
                        EntriesOf(item.Student.Id, columns.Activities, grades)))
                    .ToList());
        }

        /// <summary>One student's own grades: nobody else's are read, and hidden activities are left out.</summary>
        public async Task<MyGradesResponse> LoadForStudentAsync(
            Guid groupId,
            Guid studentId,
            CancellationToken cancellationToken = default)
        {
            var columns = await LoadColumnsAsync(groupId, withHidden: false, cancellationToken);
            var grades = await LoadGradesAsync(columns.Activities, studentId, cancellationToken);

            return new MyGradesResponse(
                groupId,
                columns.Sections,
                EntriesOf(studentId, columns.Activities, grades));
        }

        private async Task<Columns> LoadColumnsAsync(Guid groupId, bool withHidden, CancellationToken cancellationToken)
        {
            var sections = await _courseRepository.GetSectionsAsync(groupId, cancellationToken);
            var bySection = (await _courseRepository.GetActivitiesAsync(groupId, cancellationToken))
                .Where(activity => GradeEntries.MaxPointsOf(activity) > 0 && (withHidden || !activity.Hidden))
                .ToLookup(activity => activity.SectionId);
            var graded = sections.Where(section => bySection.Contains(section.Id)).ToList();

            return new Columns(
                graded
                    .Select(section => new GradeSectionResponse(
                        section.Id,
                        section.Title,
                        bySection[section.Id]
                            .Select(activity => new GradeItemResponse(
                                activity.Id,
                                activity.Kind,
                                activity.Title,
                                GradeEntries.MaxPointsOf(activity)!.Value,
                                activity.DueAt,
                                activity.Hidden))
                            .ToList()))
                    .ToList(),
                graded.SelectMany(section => bySection[section.Id]).ToList());
        }

        private async Task<Grades> LoadGradesAsync(
            IReadOnlyList<CourseActivity> activities,
            Guid? studentId,
            CancellationToken cancellationToken)
        {
            var assignmentIds = IdsOf(activities, ActivityKinds.Assignment);
            var quizIds = IdsOf(activities, ActivityKinds.Quiz);

            // As on every other read of a quiz: an attempt whose time ran out counts at once.
            await _attemptCloser.CloseOverdueAsync(quizIds, studentId, cancellationToken);

            var work = await _assignmentRepository.GetGradedWorkAsync(assignmentIds, studentId, cancellationToken);
            var attempts = await _quizRepository.GetSubmittedAttemptsAsync(quizIds, studentId, cancellationToken);
            var graders = await _assignmentRepository.GetDisplayNamesAsync(
                work.Select(item => item.GradedById).OfType<Guid>().Distinct().ToList(),
                cancellationToken);

            return new Grades(
                work.ToDictionary(item => (item.ActivityId, item.StudentId)),
                attempts.ToLookup(attempt => (attempt.ActivityId, attempt.StudentId)),
                graders);
        }

        private IReadOnlyList<GradeEntryResponse> EntriesOf(
            Guid studentId,
            IReadOnlyList<CourseActivity> activities,
            Grades grades)
        {
            var now = _timeProvider.GetUtcNow();

            return activities
                .Select(activity =>
                {
                    if (activity.Kind == ActivityKinds.Quiz)
                    {
                        return GradeEntries.OfQuiz(activity, grades.Attempts[(activity.Id, studentId)], now);
                    }

                    var work = grades.Work.GetValueOrDefault((activity.Id, studentId));
                    var gradedBy = work?.GradedById is { } graderId ? grades.Graders.GetValueOrDefault(graderId) : null;

                    return GradeEntries.OfAssignment(activity, work, gradedBy, now);
                })
                .ToList();
        }

        private static List<Guid> IdsOf(IEnumerable<CourseActivity> activities, string kind)
        {
            return activities.Where(activity => activity.Kind == kind).Select(activity => activity.Id).ToList();
        }

        /// <summary>The graded activities, in the order of the items of <paramref name="Sections"/>.</summary>
        private sealed record Columns(
            IReadOnlyList<GradeSectionResponse> Sections,
            IReadOnlyList<CourseActivity> Activities);

        private sealed record Grades(
            IReadOnlyDictionary<(Guid ActivityId, Guid StudentId), GradedWork> Work,
            ILookup<(Guid ActivityId, Guid StudentId), QuizAttempt> Attempts,
            IReadOnlyDictionary<Guid, string> Graders);
    }
}
