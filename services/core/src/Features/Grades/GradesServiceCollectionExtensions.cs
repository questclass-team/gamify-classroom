using QuestClass.Core.Features.Grades.ExportGrades;
using QuestClass.Core.Features.Grades.GetGradebook;
using QuestClass.Core.Features.Grades.GetMyGrades;
using QuestClass.Core.Features.Grades.Shared;

namespace QuestClass.Core.Features.Grades
{
    public static class GradesServiceCollectionExtensions
    {
        /// <summary>The course gradebook (SCRUM-48), computed from assignments and quizzes.</summary>
        public static IServiceCollection AddGradesFeature(this IServiceCollection services)
        {
            services.AddScoped<GradebookLoader>();

            services.AddScoped<GetGradebookHandler>();
            services.AddScoped<GetMyGradesHandler>();
            services.AddScoped<ExportGradesHandler>();

            return services;
        }
    }
}
