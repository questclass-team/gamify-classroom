using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.GetQuizAttempt
{
    /// <summary>The teacher's review of an attempt, whatever the quiz reveals to students.</summary>
    public sealed class GetQuizAttemptHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly ICourseRepository _courseRepository;

        public GetQuizAttemptHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            ICourseRepository courseRepository)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _courseRepository = courseRepository;
        }

        public async Task<Result<QuizAttemptReviewResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            Guid attemptId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForOwnerAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<QuizAttemptReviewResponse>.Failure(target.Error);
            }

            var attempt = await _quizRepository.GetAttemptAsync(activityId, attemptId, cancellationToken);

            if (attempt is null)
            {
                return Result<QuizAttemptReviewResponse>.Failure(QuizErrors.AttemptNotFound());
            }

            if (attempt.IsRunning)
            {
                return Result<QuizAttemptReviewResponse>.Failure(QuizErrors.AttemptRunning());
            }

            var questions = await _quizRepository.GetQuestionsAsync(activityId, cancellationToken);
            var studentName = await _courseRepository.GetDisplayNameAsync(attempt.StudentId, cancellationToken);

            return Result<QuizAttemptReviewResponse>.Success(
                attempt.ToReview(target.Value.Activity, questions, studentName));
        }
    }
}
