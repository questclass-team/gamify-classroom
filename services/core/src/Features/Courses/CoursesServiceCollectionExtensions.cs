using QuestClass.Core.Features.Courses.CreateActivity;
using QuestClass.Core.Features.Courses.CreateAnnouncement;
using QuestClass.Core.Features.Courses.CreateSection;
using QuestClass.Core.Features.Courses.DeleteActivity;
using QuestClass.Core.Features.Courses.DeleteAnnouncement;
using QuestClass.Core.Features.Courses.DeleteSection;
using QuestClass.Core.Features.Courses.GetCourse;
using QuestClass.Core.Features.Courses.ReorderActivities;
using QuestClass.Core.Features.Courses.ReorderSections;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Courses.UpdateActivity;
using QuestClass.Core.Features.Courses.UpdateAnnouncement;
using QuestClass.Core.Features.Courses.UpdateCourse;
using QuestClass.Core.Features.Courses.UpdateSection;

namespace QuestClass.Core.Features.Courses
{
    public static class CoursesServiceCollectionExtensions
    {
        /// <summary>The course of a class group (SCRUM-42): details, sections, activities and announcements.</summary>
        public static IServiceCollection AddCoursesFeature(this IServiceCollection services)
        {
            services.AddScoped<CourseAccess>();
            services.AddScoped<CourseLoader>();

            services.AddScoped<GetCourseHandler>();
            services.AddScoped<UpdateCourseHandler>();

            services.AddScoped<CreateSectionHandler>();
            services.AddScoped<UpdateSectionHandler>();
            services.AddScoped<DeleteSectionHandler>();
            services.AddScoped<ReorderSectionsHandler>();

            services.AddScoped<CreateActivityHandler>();
            services.AddScoped<UpdateActivityHandler>();
            services.AddScoped<DeleteActivityHandler>();
            services.AddScoped<ReorderActivitiesHandler>();

            services.AddScoped<CreateAnnouncementHandler>();
            services.AddScoped<UpdateAnnouncementHandler>();
            services.AddScoped<DeleteAnnouncementHandler>();

            return services;
        }
    }
}
