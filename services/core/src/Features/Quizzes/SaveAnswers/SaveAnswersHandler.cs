using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.SaveAnswers
{
    /// <summary>
    /// Saves the answers of a running attempt while the student works, so they are there to grade when the time runs out.
    /// </summary>
    public sealed class SaveAnswersHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;

        public SaveAnswersHandler(QuizAccess quizAccess, IQuizRepository quizRepository)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
        }

        /// <remarks><see cref="QuizAnswersValidator"/> has already checked that there are answers.</remarks>
        public async Task<Result> HandleAsync(
            Guid studentId,
            Guid activityId,
            Guid attemptId,
            QuizAnswersRequest request,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForTakingAsync(studentId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result.Failure(target.Error);
            }

            return await _quizRepository.ChangeAsync(
                activityId,
                _ => SaveAsync(studentId, activityId, attemptId, request, cancellationToken),
                cancellationToken);
        }

        private async Task<Result> SaveAsync(
            Guid studentId,
            Guid activityId,
            Guid attemptId,
            QuizAnswersRequest request,
            CancellationToken cancellationToken)
        {
            var attempt = await _quizRepository.GetAttemptAsync(activityId, attemptId, cancellationToken);

            if (attempt is null || attempt.StudentId != studentId)
            {
                return Result.Failure(QuizErrors.AttemptNotFound());
            }

            if (!attempt.IsRunning)
            {
                return Result.Failure(QuizErrors.AttemptFinished());
            }

            var questions = await _quizRepository.GetQuestionsAsync(activityId, cancellationToken);
            var answers = QuizAnswers.Read(questions, request.Answers!);

            if (answers.IsFailure)
            {
                return Result.Failure(answers.Error);
            }

            attempt.Answers = answers.Value;
            return Result.Success();
        }
    }
}
