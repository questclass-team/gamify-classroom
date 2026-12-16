using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Assignments.GradeSubmission
{
    /// <summary>Saves a grade for a student's work and sends its new points to Game.</summary>
    public sealed class GradeSubmissionHandler
    {
        private readonly AssignmentAccess _assignmentAccess;
        private readonly IAssignmentRepository _assignmentRepository;
        private readonly IGroupRepository _groupRepository;
        private readonly IUserRepository _userRepository;
        private readonly AssignmentRewards _assignmentRewards;
        private readonly TimeProvider _timeProvider;
        private readonly ILogger<GradeSubmissionHandler> _logger;

        public GradeSubmissionHandler(
            AssignmentAccess assignmentAccess,
            IAssignmentRepository assignmentRepository,
            IGroupRepository groupRepository,
            IUserRepository userRepository,
            AssignmentRewards assignmentRewards,
            TimeProvider timeProvider,
            ILogger<GradeSubmissionHandler> logger)
        {
            _assignmentAccess = assignmentAccess;
            _assignmentRepository = assignmentRepository;
            _groupRepository = groupRepository;
            _userRepository = userRepository;
            _assignmentRewards = assignmentRewards;
            _timeProvider = timeProvider;
            _logger = logger;
        }

        /// <remarks><see cref="GradeSubmissionValidator"/> has already checked the points' form and the comment.</remarks>
        public async Task<Result<SubmissionRowResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            Guid studentId,
            GradeSubmissionRequest request,
            CancellationToken cancellationToken = default)
        {
            var target = await _assignmentAccess.ForGradingAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<SubmissionRowResponse>.Failure(target.Error);
            }

            var assignment = target.Value.Activity;
            var student = await _groupRepository.GetForMemberAsync(groupId, studentId, cancellationToken) is null
                ? null
                : await _userRepository.GetByIdAsync(studentId, cancellationToken);

            if (student is null)
            {
                return Result<SubmissionRowResponse>.Failure(AssignmentErrors.StudentNotFound());
            }

            var points = (int)request.Points!.Value;

            if (points > assignment.MaxPoints)
            {
                return Result<SubmissionRowResponse>.Failure(Error.InvalidField(
                    "Points",
                    $"Points must be a whole number from 0 to {assignment.MaxPoints}."));
            }

            var submission = await _assignmentRepository.GetAsync(activityId, studentId, cancellationToken);

            if (submission is null)
            {
                // Grading work that was never handed in, for example 0 for missing work.
                submission = new AssignmentSubmission { ActivityId = activityId, StudentId = studentId };
                _assignmentRepository.Add(submission);
            }

            submission.Points = points;
            submission.Feedback = CourseText.Clean(request.Feedback);
            submission.GradedAt = _timeProvider.GetUtcNow().ToDatabasePrecision();
            submission.GradedById = teacherId;
            AssignmentRewards.Prepare(assignment, submission, teacherId);

            if (!await _assignmentRepository.TrySaveChangesAsync(cancellationToken))
            {
                return Result<SubmissionRowResponse>.Failure(AssignmentErrors.ChangedMeanwhile());
            }

            _logger.LogInformation(
                "Assignment work graded. ActivityId: {ActivityId}, StudentId: {StudentId}, Points: {Points}",
                activityId,
                studentId,
                points);

            await _assignmentRewards.SendAsync(groupId, assignment, submission, teacherId, cancellationToken);

            var graderNames = await _assignmentRepository.GetDisplayNamesAsync([teacherId], cancellationToken);

            return Result<SubmissionRowResponse>.Success(
                submission.ToRowResponse(student, assignment.DueAt, graderNames));
        }
    }
}
