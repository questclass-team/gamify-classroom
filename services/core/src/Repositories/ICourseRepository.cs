using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>
    /// The course of a group: its details, sections, activities and announcements. Callers check first that the group
    /// is the caller's (see CourseAccess); these methods only scope ids to the group.
    /// </summary>
    public interface ICourseRepository
    {
        /// <summary>The saved details, or null while the teacher has never saved them (the course is then empty).</summary>
        Task<Course?> GetDetailsAsync(Guid groupId, CancellationToken cancellationToken = default);

        /// <summary>Inserts the details the first time and updates them afterwards.</summary>
        Task SaveDetailsAsync(Course details, CancellationToken cancellationToken = default);

        /// <summary>"First Last" of a user, also of a deleted account; empty when the id is unknown.</summary>
        /// <summary>Saves the banner of a course; a missing course row is created, its details left empty.</summary>
        Task SaveBannerAsync(Course details, CancellationToken cancellationToken = default);

        /// <summary>The courses with a banner among the given groups, by group id.</summary>
        Task<IReadOnlyDictionary<Guid, Course>> GetBannersAsync(
            IReadOnlyCollection<Guid> groupIds,
            CancellationToken cancellationToken = default);

        Task<string> GetDisplayNameAsync(Guid userId, CancellationToken cancellationToken = default);

        /// <summary>The group's sections in the teacher's order.</summary>
        Task<IReadOnlyList<CourseSection>> GetSectionsAsync(Guid groupId, CancellationToken cancellationToken = default);

        /// <summary>The activities of all the group's sections, each section's in the teacher's order.</summary>
        Task<IReadOnlyList<CourseActivity>> GetActivitiesAsync(
            Guid groupId,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// The meetings, assignments and quizzes of the given groups that touch the time range [rangeStart, rangeEnd): a meeting that
        /// starts before its end and has not ended before its start, a deadline or closing time within it. Soonest
        /// first; activities without a date are left out.
        /// </summary>
        Task<IReadOnlyList<DatedActivity>> GetDatedActivitiesAsync(
            IReadOnlyCollection<Guid> groupIds,
            DateTimeOffset rangeStart,
            DateTimeOffset rangeEnd,
            bool withHidden,
            CancellationToken cancellationToken = default);

        /// <summary>The activities of one section in the teacher's order.</summary>
        Task<IReadOnlyList<CourseActivity>> GetSectionActivitiesAsync(
            Guid sectionId,
            CancellationToken cancellationToken = default);

        /// <summary>The group's announcements, newest first, with their authors' names.</summary>
        Task<IReadOnlyList<AnnouncementWithAuthor>> GetAnnouncementsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default);

        /// <summary>The section (tracked for changes), or null when it is not in the group.</summary>
        Task<CourseSection?> GetSectionAsync(Guid groupId, Guid sectionId, CancellationToken cancellationToken = default);

        /// <summary>Adds the section after the group's last one.</summary>
        Task AddSectionAsync(CourseSection section, CancellationToken cancellationToken = default);

        /// <summary>Deletes the section; the database deletes its activities with it.</summary>
        Task DeleteSectionAsync(CourseSection section, CancellationToken cancellationToken = default);

        /// <summary>
        /// Gives the sections the positions of <paramref name="orderedIds"/>; false (nothing changes) unless the list
        /// holds every section of the group exactly once.
        /// </summary>
        Task<bool> TryReorderSectionsAsync(
            Guid groupId,
            IReadOnlyList<Guid> orderedIds,
            CancellationToken cancellationToken = default);

        /// <summary>The activity (tracked for changes), or null when it is not in one of the group's sections.</summary>
        Task<CourseActivity?> GetActivityAsync(Guid groupId, Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>The group whose course has the activity, or null when there is no such activity.</summary>
        Task<Guid?> GetGroupIdOfActivityAsync(Guid activityId, CancellationToken cancellationToken = default);

        /// <summary>Adds the activity after the last one of its section.</summary>
        Task AddActivityAsync(CourseActivity activity, CancellationToken cancellationToken = default);

        /// <summary>Puts the tracked activity at the end of <paramref name="sectionId"/> (call before saving).</summary>
        Task MoveToEndAsync(CourseActivity activity, Guid sectionId, CancellationToken cancellationToken = default);

        Task DeleteActivityAsync(CourseActivity activity, CancellationToken cancellationToken = default);

        /// <summary>
        /// Gives the section's activities the positions of <paramref name="orderedIds"/>; false (nothing changes)
        /// unless the list holds every activity of the section exactly once.
        /// </summary>
        Task<bool> TryReorderActivitiesAsync(
            Guid sectionId,
            IReadOnlyList<Guid> orderedIds,
            CancellationToken cancellationToken = default);

        /// <summary>The announcement (tracked for changes), or null when it is not in the group.</summary>
        Task<CourseAnnouncement?> GetAnnouncementAsync(
            Guid groupId,
            Guid announcementId,
            CancellationToken cancellationToken = default);

        Task AddAnnouncementAsync(CourseAnnouncement announcement, CancellationToken cancellationToken = default);

        Task DeleteAnnouncementAsync(CourseAnnouncement announcement, CancellationToken cancellationToken = default);

        /// <summary>Saves the changes made to tracked sections, activities and announcements (changed columns only).</summary>
        Task SaveChangesAsync(CancellationToken cancellationToken = default);
    }

    public sealed record DatedActivity(Guid GroupId, CourseActivity Activity);

    public sealed record AnnouncementWithAuthor(CourseAnnouncement Announcement, string AuthorName);
}
