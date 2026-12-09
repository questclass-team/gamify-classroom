using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>Mappings used by more than one Courses slice.</summary>
    public static class CourseMappings
    {
        public static CourseActivityResponse ToResponse(this CourseActivity activity)
        {
            return new CourseActivityResponse(
                activity.Id,
                activity.SectionId,
                activity.Kind,
                activity.Title,
                activity.Summary,
                activity.Hidden,
                activity.Body,
                activity.Url,
                activity.StartsAt,
                activity.EndsAt,
                activity.Place,
                File: null,
                activity.CreatedAt,
                activity.UpdatedAt);
        }

        /// <param name="section">The section.</param>
        /// <param name="activities">Its activities in order, already filtered for the caller.</param>
        public static CourseSectionResponse ToResponse(
            this CourseSection section,
            IEnumerable<CourseActivity> activities)
        {
            return new CourseSectionResponse(
                section.Id,
                section.Title,
                section.Summary,
                activities.Select(activity => activity.ToResponse()).ToList());
        }

        public static CourseAnnouncementResponse ToResponse(this CourseAnnouncement announcement, string authorName)
        {
            return new CourseAnnouncementResponse(
                announcement.Id,
                announcement.Title,
                announcement.Body,
                authorName,
                announcement.CreatedAt,
                announcement.UpdatedAt);
        }

        public static CourseAnnouncementResponse ToResponse(this AnnouncementWithAuthor item)
        {
            return item.Announcement.ToResponse(item.AuthorName);
        }
    }
}
