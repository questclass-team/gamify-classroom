using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>Mappings used by more than one Courses slice.</summary>
    public static class CourseMappings
    {
        /// <param name="activity">The activity.</param>
        /// <param name="myResult">assignment, for a student: their own result.</param>
        /// <param name="submissionCounts">assignment, for the teacher: the group's work on it.</param>
        public static CourseActivityResponse ToResponse(
            this CourseActivity activity,
            ActivityResultResponse? myResult = null,
            SubmissionCountsResponse? submissionCounts = null)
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
                activity.FileKey is null
                    ? null
                    : new CourseFileResponse(activity.FileName!, activity.FileSize ?? 0, activity.FileContentType!),
                activity.DueAt,
                activity.MaxPoints,
                activity.LateAllowed,
                myResult,
                submissionCounts,
                activity.CreatedAt,
                activity.UpdatedAt);
        }

        /// <summary>The course's banner, or null while it has none.</summary>
        public static CourseBannerResponse? ToBannerResponse(this Course? course)
        {
            return course?.BannerKey is null
                ? null
                : new CourseBannerResponse(BannerUrl(course.BannerKey), course.BannerFocusX, course.BannerFocusY);
        }

        /// <summary>
        /// The public address of a banner image. An image tag sends no access token, so banners are served without
        /// one; the 128-bit random name is the only way to reach the file.
        /// </summary>
        public static string BannerUrl(string bannerKey)
        {
            return $"/api/core/media/{bannerKey}";
        }

        /// <param name="section">The section.</param>
        /// <param name="activities">Its activities in order, already filtered for the caller and mapped.</param>
        public static CourseSectionResponse ToResponse(
            this CourseSection section,
            IEnumerable<CourseActivityResponse> activities)
        {
            return new CourseSectionResponse(section.Id, section.Title, section.Summary, activities.ToList());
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
