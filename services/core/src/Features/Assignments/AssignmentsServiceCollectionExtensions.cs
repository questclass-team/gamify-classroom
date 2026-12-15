using QuestClass.Core.Features.Assignments.DownloadMyFile;
using QuestClass.Core.Features.Assignments.DownloadSubmissionFile;
using QuestClass.Core.Features.Assignments.GetMySubmission;
using QuestClass.Core.Features.Assignments.GradeSubmission;
using QuestClass.Core.Features.Assignments.ListSubmissions;
using QuestClass.Core.Features.Assignments.Shared;
using QuestClass.Core.Features.Assignments.SubmitWork;
using QuestClass.Core.Features.Assignments.WithdrawWork;

namespace QuestClass.Core.Features.Assignments
{
    public static class AssignmentsServiceCollectionExtensions
    {
        /// <summary>Handing in and grading the work on course assignments (SCRUM-44).</summary>
        public static IServiceCollection AddAssignmentsFeature(this IServiceCollection services)
        {
            services.AddScoped<AssignmentAccess>();
            services.AddScoped<AssignmentRewards>();
            services.AddScoped<SubmissionFiles>();

            services.AddScoped<GetMySubmissionHandler>();
            services.AddScoped<SubmitWorkHandler>();
            services.AddScoped<WithdrawWorkHandler>();
            services.AddScoped<DownloadMyFileHandler>();

            services.AddScoped<ListSubmissionsHandler>();
            services.AddScoped<DownloadSubmissionFileHandler>();
            services.AddScoped<GradeSubmissionHandler>();

            return services;
        }
    }
}
