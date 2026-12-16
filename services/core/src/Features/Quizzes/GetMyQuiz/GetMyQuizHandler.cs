using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.GetMyQuiz
{
    /// <summary>A student's own attempts at a quiz and their score.</summary>
    public sealed class GetMyQuizHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly TimeProvider _timeProvider;

        public GetMyQuizHandler(QuizAccess quizAccess, IQuizRepository quizRepository, TimeProvider timeProvider)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _timeProvider = timeProvider;
        }

        public async Task<Result<MyQuizResponse>> HandleAsync(
            Guid studentId,
            Guid activityId,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForMemberAsync(studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<MyQuizResponse>.Failure(target.Error);
            }

            var attempts = await _quizRepository.GetAttemptsOfStudentAsync(studentId, [activityId], cancellationToken);

            return Result<MyQuizResponse>.Success(
                target.Value.Activity.ToMyQuiz(attempts, _timeProvider.GetUtcNow()));
        }
    }
}
