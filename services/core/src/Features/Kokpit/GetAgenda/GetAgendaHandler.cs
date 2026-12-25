using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Grades.Shared;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Kokpit.GetAgenda
{
    /// <summary>The dated items of all the caller's courses: meetings, deadlines and quiz closing times.</summary>
    public sealed class GetAgendaHandler
    {
        private readonly IGroupRepository _groupRepository;
        private readonly ICourseRepository _courseRepository;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IQuizRepository _quizRepository;
        private readonly QuizAttemptCloser _attemptCloser;
        private readonly TimeProvider _timeProvider;

        public GetAgendaHandler(
            IGroupRepository groupRepository,
            ICourseRepository courseRepository,
            IAssignmentRepository assignmentRepository,
            IQuizRepository quizRepository,
            QuizAttemptCloser attemptCloser,
            TimeProvider timeProvider)
        {
            _groupRepository = groupRepository;
            _courseRepository = courseRepository;
            _assignmentRepository = assignmentRepository;
            _quizRepository = quizRepository;
            _attemptCloser = attemptCloser;
            _timeProvider = timeProvider;
        }

        public async Task<Result<IReadOnlyList<AgendaItemResponse>>> HandleAsync(
            KokpitCaller caller,
            GetAgendaRequest request,
            CancellationToken cancellationToken = default)
        {
            if (!QueryValues.TryParseTime(request.From, out var from)
                || !QueryValues.TryParseTime(request.To, out var to)
                || from is null
                || to is null)
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            var groupNames = await _groupRepository.GetNamesOfCallerAsync(caller.Id, caller.Role, cancellationToken);
            var isTeacher = caller.Role == Role.Teacher;

            // A student never receives a hidden activity, not even its title.
            var dated = await _courseRepository.GetDatedActivitiesAsync(
                groupNames.Keys.ToList(),
                from.Value,
                to.Value,
                withHidden: isTeacher,
                cancellationToken);
            var statuses = isTeacher
                ? new Dictionary<Guid, string>()
                : await LoadStatusesAsync(caller.Id, dated.Select(item => item.Activity).ToList(), cancellationToken);

            return Result<IReadOnlyList<AgendaItemResponse>>.Success(dated
                .Select(item => ToResponse(
                    item,
                    groupNames[item.GroupId],
                    statuses.GetValueOrDefault(item.Activity.Id)))
                .ToList());
        }

        /// <summary>Where the student stands with each assignment and quiz, as the gradebook shows it.</summary>
        private async Task<Dictionary<Guid, string>> LoadStatusesAsync(
            Guid studentId,
            IReadOnlyList<CourseActivity> activities,
            CancellationToken cancellationToken)
        {
            var assignments = activities.Where(activity => activity.Kind == ActivityKinds.Assignment).ToList();
            var quizzes = activities.Where(activity => activity.Kind == ActivityKinds.Quiz).ToList();
            var quizIds = quizzes.Select(quiz => quiz.Id).ToList();

            // As on every other read of a quiz: an attempt whose time ran out counts at once.
            await _attemptCloser.CloseOverdueAsync(quizIds, studentId, cancellationToken);

            var work = (await _assignmentRepository.GetGradedWorkAsync(
                    assignments.Select(assignment => assignment.Id).ToList(),
                    studentId,
                    cancellationToken))
                .ToDictionary(item => item.ActivityId);
            var attempts = (await _quizRepository.GetSubmittedAttemptsAsync(quizIds, studentId, cancellationToken))
                .ToLookup(attempt => attempt.ActivityId);
            var now = _timeProvider.GetUtcNow();

            return assignments
                .Select(assignment => GradeEntries.OfAssignment(assignment, work.GetValueOrDefault(assignment.Id), null, now))
                .Concat(quizzes.Select(quiz => GradeEntries.OfQuiz(quiz, attempts[quiz.Id], now)))
                .ToDictionary(entry => entry.ActivityId, entry => entry.Status);
        }

        private static AgendaItemResponse ToResponse(DatedActivity item, string groupName, string? myStatus)
        {
            var activity = item.Activity;
            var isMeeting = activity.Kind == ActivityKinds.Meeting;

            return new AgendaItemResponse(
                $"{activity.Kind}:{activity.Id}",
                activity.Kind,
                item.GroupId,
                groupName,
                activity.Id,
                activity.Title,
                (isMeeting ? activity.StartsAt : activity.DueAt)!.Value,
                isMeeting ? activity.EndsAt : null,
                isMeeting ? activity.Place : null,
                isMeeting ? activity.Url : null,
                activity.Hidden,
                myStatus);
        }
    }
}
