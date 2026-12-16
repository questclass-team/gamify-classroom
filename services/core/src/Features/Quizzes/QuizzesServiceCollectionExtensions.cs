using QuestClass.Core.Features.Quizzes.GetMyAttempt;
using QuestClass.Core.Features.Quizzes.GetMyQuiz;
using QuestClass.Core.Features.Quizzes.GetQuizAttempt;
using QuestClass.Core.Features.Quizzes.GetQuizResults;
using QuestClass.Core.Features.Quizzes.GetQuizSetup;
using QuestClass.Core.Features.Quizzes.SaveAnswers;
using QuestClass.Core.Features.Quizzes.SaveQuiz;
using QuestClass.Core.Features.Quizzes.Shared;
using QuestClass.Core.Features.Quizzes.StartAttempt;
using QuestClass.Core.Features.Quizzes.SubmitAttempt;

namespace QuestClass.Core.Features.Quizzes
{
    public static class QuizzesServiceCollectionExtensions
    {
        /// <summary>Course quizzes graded by the server (SCRUM-46): the teacher's editor and results, students' attempts.</summary>
        public static IServiceCollection AddQuizzesFeature(this IServiceCollection services)
        {
            services.AddScoped<QuizAccess>();
            services.AddScoped<QuizAttemptCloser>();
            services.AddScoped<QuizRewards>();
            services.AddScoped<QuizSweep>();
            services.AddHostedService<QuizSweepService>();

            services.AddScoped<GetQuizSetupHandler>();
            services.AddScoped<SaveQuizHandler>();
            services.AddScoped<GetQuizResultsHandler>();
            services.AddScoped<GetQuizAttemptHandler>();

            services.AddScoped<GetMyQuizHandler>();
            services.AddScoped<StartAttemptHandler>();
            services.AddScoped<SaveAnswersHandler>();
            services.AddScoped<SubmitAttemptHandler>();
            services.AddScoped<GetMyAttemptHandler>();

            return services;
        }
    }
}
