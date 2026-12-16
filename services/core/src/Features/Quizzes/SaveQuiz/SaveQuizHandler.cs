using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Quizzes.SaveQuiz
{
    /// <summary>Saves the settings of a quiz and, until somebody has started it, its questions.</summary>
    public sealed class SaveQuizHandler
    {
        private readonly QuizAccess _quizAccess;
        private readonly IQuizRepository _quizRepository;
        private readonly CourseLoader _courseLoader;
        private readonly TimeProvider _timeProvider;

        public SaveQuizHandler(
            QuizAccess quizAccess,
            IQuizRepository quizRepository,
            CourseLoader courseLoader,
            TimeProvider timeProvider)
        {
            _quizAccess = quizAccess;
            _quizRepository = quizRepository;
            _courseLoader = courseLoader;
            _timeProvider = timeProvider;
        }

        /// <remarks><see cref="SaveQuizValidator"/> has already checked the settings and the questions.</remarks>
        public async Task<Result<QuizSavedResponse>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            Guid activityId,
            SaveQuizRequest request,
            CancellationToken cancellationToken = default)
        {
            var target = await _quizAccess.ForEditingAsync(groupId, teacherId, activityId, cancellationToken);

            if (target.IsFailure)
            {
                return Result<QuizSavedResponse>.Failure(target.Error);
            }

            var saved = await _quizRepository.ChangeAsync(
                activityId,
                activity => SaveAsync(activity, request, cancellationToken),
                cancellationToken);

            if (saved.IsFailure)
            {
                return Result<QuizSavedResponse>.Failure(saved.Error);
            }

            var (changed, setup) = saved.Value;

            return Result<QuizSavedResponse>.Success(new QuizSavedResponse(
                await _courseLoader.LoadActivityAsync(groupId, changed, cancellationToken),
                setup));
        }

        private async Task<Result<(CourseActivity Activity, QuizSetupResponse Setup)>> SaveAsync(
            CourseActivity? activity,
            SaveQuizRequest request,
            CancellationToken cancellationToken)
        {
            if (activity is null)
            {
                return Result<(CourseActivity, QuizSetupResponse)>.Failure(CourseErrors.ActivityNotFound());
            }

            var attemptCount = await _quizRepository.CountAttemptsAsync(activity.Id, cancellationToken);

            if (request.Questions is not null && attemptCount > 0)
            {
                return Result<(CourseActivity, QuizSetupResponse)>.Failure(QuizErrors.HasAttempts());
            }

            var quiz = activity.Quiz!;
            var questions = request.Questions is null
                ? await _quizRepository.GetQuestionsAsync(activity.Id, cancellationToken)
                : ToQuestions(activity.Id, request.Questions);

            if (request.Questions is not null)
            {
                await _quizRepository.ReplaceQuestionsAsync(activity.Id, questions, cancellationToken);
                quiz.Summarize(questions);
            }

            quiz.OpensAt = request.OpensAt?.ToDatabasePrecision();
            quiz.TimeLimitMinutes = (int?)request.TimeLimitMinutes;
            quiz.AttemptsAllowed = (int)request.AttemptsAllowed!.Value;
            quiz.Grading = request.Grading!;
            quiz.Reveal = request.Reveal!;
            activity.DueAt = request.ClosesAt?.ToDatabasePrecision();
            activity.UpdatedAt = _timeProvider.GetUtcNow().ToDatabasePrecision();

            return Result<(CourseActivity, QuizSetupResponse)>.Success((activity, activity.ToSetup(questions, attemptCount)));
        }

        private static List<QuizQuestion> ToQuestions(Guid activityId, IReadOnlyList<SaveQuizQuestion> questions)
        {
            return questions
                .Select((question, index) => new QuizQuestion
                {
                    ActivityId = activityId,
                    Position = index,
                    Type = question.Type!,
                    Prompt = CourseText.Clean(question.Prompt),
                    Points = question.Points!.Value,
                    Options = question.Options!
                        .Select(option => new QuizOption { Text = CourseText.Clean(option.Text), Correct = option.Correct })
                        .ToList()
                })
                .ToList();
        }
    }
}
