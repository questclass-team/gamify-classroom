using QuestClass.Core.Common.Results;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>
    /// Ids that are missing or belong to another group's course. A group the caller may not see answers like the
    /// rest of the group endpoints (<c>Groups.NotFound</c>), and a change to an archived group <c>Groups.Archived</c>.
    /// </summary>
    public static class CourseErrors
    {
        public static Error SectionNotFound()
        {
            return Error.NotFound("Courses.SectionNotFound", "The section does not exist in this course.");
        }

        public static Error ActivityNotFound()
        {
            return Error.NotFound("Courses.ActivityNotFound", "The activity does not exist in this course.");
        }

        public static Error BannerNotFound()
        {
            return Error.NotFound("Courses.BannerNotFound", "The course has no banner.");
        }

        public static Error AnnouncementNotFound()
        {
            return Error.NotFound("Courses.AnnouncementNotFound", "The announcement does not exist in this course.");
        }
    }
}
