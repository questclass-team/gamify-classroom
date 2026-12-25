using Microsoft.EntityFrameworkCore;
using Npgsql;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class CourseRepository : ICourseRepository
    {
        private readonly CoreDbContext _dbContext;

        public CourseRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public Task<Course?> GetDetailsAsync(Guid groupId, CancellationToken cancellationToken = default)
        {
            return _dbContext.Courses.SingleOrDefaultAsync(course => course.GroupId == groupId, cancellationToken);
        }

        public Task SaveDetailsAsync(Course details, CancellationToken cancellationToken = default)
        {
            return SaveAsync(
                details,
                stored =>
                {
                    stored.About = details.About;
                    stored.Code = details.Code;
                    stored.StartsOn = details.StartsOn;
                    stored.EndsOn = details.EndsOn;
                    stored.Breaks = details.Breaks;
                    stored.UpdatedAt = details.UpdatedAt;
                },
                cancellationToken);
        }

        public Task SaveBannerAsync(Course details, CancellationToken cancellationToken = default)
        {
            return SaveAsync(
                details,
                stored =>
                {
                    stored.BannerKey = details.BannerKey;
                    stored.BannerFocusX = details.BannerFocusX;
                    stored.BannerFocusY = details.BannerFocusY;
                    stored.UpdatedAt = details.UpdatedAt;
                },
                cancellationToken);
        }

        public async Task<IReadOnlyDictionary<Guid, Course>> GetBannersAsync(
            IReadOnlyCollection<Guid> groupIds,
            CancellationToken cancellationToken = default)
        {
            if (groupIds.Count == 0)
            {
                return new Dictionary<Guid, Course>();
            }

            return await _dbContext.Courses
                .AsNoTracking()
                .Where(course => groupIds.Contains(course.GroupId) && course.BannerKey != null)
                .ToDictionaryAsync(course => course.GroupId, cancellationToken);
        }

        /// <param name="details">The course row, tracked or new.</param>
        /// <param name="copyTo">Copies the changed fields onto the row a concurrent first save inserted.</param>
        /// <param name="cancellationToken">Cancels the save.</param>
        private async Task SaveAsync(Course details, Action<Course> copyTo, CancellationToken cancellationToken)
        {
            if (_dbContext.Entry(details).State == EntityState.Detached)
            {
                _dbContext.Courses.Add(details);
            }

            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException exception)
                when (exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // A concurrent first save inserted the row a moment earlier: overwrite only what this save changes.
                _dbContext.Entry(details).State = EntityState.Detached;
                var stored = await _dbContext.Courses.SingleAsync(course => course.GroupId == details.GroupId, cancellationToken);
                copyTo(stored);
                await _dbContext.SaveChangesAsync(cancellationToken);
            }
        }

        public async Task<string> GetDisplayNameAsync(Guid userId, CancellationToken cancellationToken = default)
        {
            var user = await _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .SingleOrDefaultAsync(candidate => candidate.Id == userId, cancellationToken);

            return user?.DisplayName ?? string.Empty;
        }

        public async Task<IReadOnlyList<CourseSection>> GetSectionsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.CourseSections
                .AsNoTracking()
                .Where(section => section.GroupId == groupId)
                .OrderBy(section => section.Position)
                .ThenBy(section => section.CreatedAt)
                .ThenBy(section => section.Id)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<CourseActivity>> GetActivitiesAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            return await (
                    from activity in _dbContext.CourseActivities
                    join section in _dbContext.CourseSections on activity.SectionId equals section.Id
                    where section.GroupId == groupId
                    orderby activity.Position, activity.CreatedAt, activity.Id
                    select activity)
                .AsNoTracking()
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<DatedActivity>> GetDatedActivitiesAsync(
            IReadOnlyCollection<Guid> groupIds,
            DateTimeOffset rangeStart,
            DateTimeOffset rangeEnd,
            bool withHidden,
            CancellationToken cancellationToken = default)
        {
            if (groupIds.Count == 0)
            {
                return [];
            }

            // Only meetings have a start; only assignments and quizzes a due time.
            return await (
                    from activity in _dbContext.CourseActivities
                    join section in _dbContext.CourseSections on activity.SectionId equals section.Id
                    where groupIds.Contains(section.GroupId) && (withHidden || !activity.Hidden)
                    where (activity.StartsAt < rangeEnd && (activity.EndsAt ?? activity.StartsAt) >= rangeStart) ||
                        (activity.DueAt < rangeEnd && activity.DueAt >= rangeStart)
                    orderby activity.StartsAt ?? activity.DueAt, activity.Title, activity.Id
                    select new DatedActivity(section.GroupId, activity))
                .AsNoTracking()
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<CourseActivity>> GetSectionActivitiesAsync(
            Guid sectionId,
            CancellationToken cancellationToken = default)
        {
            return await _dbContext.CourseActivities
                .AsNoTracking()
                .Where(activity => activity.SectionId == sectionId)
                .OrderBy(activity => activity.Position)
                .ThenBy(activity => activity.CreatedAt)
                .ThenBy(activity => activity.Id)
                .ToListAsync(cancellationToken);
        }

        public async Task<IReadOnlyList<AnnouncementWithAuthor>> GetAnnouncementsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            // A deleted author keeps their name on what they wrote.
            var rows = await (
                    from announcement in _dbContext.CourseAnnouncements
                    join author in _dbContext.Users on announcement.AuthorId equals author.Id
                    where announcement.GroupId == groupId
                    orderby announcement.CreatedAt descending, announcement.Id descending
                    select new { announcement, author.FirstName, author.LastName })
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .ToListAsync(cancellationToken);

            return rows
                .Select(row => new AnnouncementWithAuthor(row.announcement, $"{row.FirstName} {row.LastName}".Trim()))
                .ToList();
        }

        public Task<CourseSection?> GetSectionAsync(Guid groupId, Guid sectionId, CancellationToken cancellationToken = default)
        {
            return _dbContext.CourseSections
                .SingleOrDefaultAsync(section => section.Id == sectionId && section.GroupId == groupId, cancellationToken);
        }

        public async Task AddSectionAsync(CourseSection section, CancellationToken cancellationToken = default)
        {
            var last = await _dbContext.CourseSections
                .Where(other => other.GroupId == section.GroupId)
                .Select(other => (int?)other.Position)
                .MaxAsync(cancellationToken);
            section.Position = last is null ? 0 : last.Value + 1;

            _dbContext.CourseSections.Add(section);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task DeleteSectionAsync(CourseSection section, CancellationToken cancellationToken = default)
        {
            _dbContext.CourseSections.Remove(section);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task<bool> TryReorderSectionsAsync(
            Guid groupId,
            IReadOnlyList<Guid> orderedIds,
            CancellationToken cancellationToken = default)
        {
            var sections = await _dbContext.CourseSections
                .Where(section => section.GroupId == groupId)
                .ToListAsync(cancellationToken);

            if (!IsPermutation(sections.Select(section => section.Id), orderedIds))
            {
                return false;
            }

            var positions = orderedIds.Select((id, index) => (id, index)).ToDictionary(pair => pair.id, pair => pair.index);

            foreach (var section in sections)
            {
                section.Position = positions[section.Id];
            }

            await _dbContext.SaveChangesAsync(cancellationToken);
            return true;
        }

        public Task<CourseActivity?> GetActivityAsync(Guid groupId, Guid activityId, CancellationToken cancellationToken = default)
        {
            return _dbContext.CourseActivities
                .SingleOrDefaultAsync(
                    activity => activity.Id == activityId &&
                        _dbContext.CourseSections.Any(section =>
                            section.Id == activity.SectionId && section.GroupId == groupId),
                    cancellationToken);
        }

        public Task<Guid?> GetGroupIdOfActivityAsync(Guid activityId, CancellationToken cancellationToken = default)
        {
            return (
                    from activity in _dbContext.CourseActivities
                    join section in _dbContext.CourseSections on activity.SectionId equals section.Id
                    where activity.Id == activityId
                    select (Guid?)section.GroupId)
                .SingleOrDefaultAsync(cancellationToken);
        }

        public async Task AddActivityAsync(CourseActivity activity, CancellationToken cancellationToken = default)
        {
            activity.Position = await NextActivityPositionAsync(activity.SectionId, cancellationToken);

            _dbContext.CourseActivities.Add(activity);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task MoveToEndAsync(CourseActivity activity, Guid sectionId, CancellationToken cancellationToken = default)
        {
            activity.Position = await NextActivityPositionAsync(sectionId, cancellationToken);
            activity.SectionId = sectionId;
        }

        public async Task DeleteActivityAsync(CourseActivity activity, CancellationToken cancellationToken = default)
        {
            _dbContext.CourseActivities.Remove(activity);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task<bool> TryReorderActivitiesAsync(
            Guid sectionId,
            IReadOnlyList<Guid> orderedIds,
            CancellationToken cancellationToken = default)
        {
            var activities = await _dbContext.CourseActivities
                .Where(activity => activity.SectionId == sectionId)
                .ToListAsync(cancellationToken);

            if (!IsPermutation(activities.Select(activity => activity.Id), orderedIds))
            {
                return false;
            }

            var positions = orderedIds.Select((id, index) => (id, index)).ToDictionary(pair => pair.id, pair => pair.index);

            foreach (var activity in activities)
            {
                activity.Position = positions[activity.Id];
            }

            await _dbContext.SaveChangesAsync(cancellationToken);
            return true;
        }

        public Task<CourseAnnouncement?> GetAnnouncementAsync(
            Guid groupId,
            Guid announcementId,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.CourseAnnouncements
                .SingleOrDefaultAsync(
                    announcement => announcement.Id == announcementId && announcement.GroupId == groupId,
                    cancellationToken);
        }

        public async Task AddAnnouncementAsync(CourseAnnouncement announcement, CancellationToken cancellationToken = default)
        {
            _dbContext.CourseAnnouncements.Add(announcement);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task DeleteAnnouncementAsync(CourseAnnouncement announcement, CancellationToken cancellationToken = default)
        {
            _dbContext.CourseAnnouncements.Remove(announcement);
            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken = default)
        {
            return _dbContext.SaveChangesAsync(cancellationToken);
        }

        private async Task<int> NextActivityPositionAsync(Guid sectionId, CancellationToken cancellationToken)
        {
            var last = await _dbContext.CourseActivities
                .Where(activity => activity.SectionId == sectionId)
                .Select(activity => (int?)activity.Position)
                .MaxAsync(cancellationToken);

            return last is null ? 0 : last.Value + 1;
        }

        /// <summary>True when <paramref name="orderedIds"/> holds exactly the stored ids, each once.</summary>
        private static bool IsPermutation(IEnumerable<Guid> storedIds, IReadOnlyList<Guid> orderedIds)
        {
            var stored = storedIds.ToHashSet();

            return orderedIds.Count == stored.Count &&
                orderedIds.Distinct().Count() == orderedIds.Count &&
                orderedIds.All(stored.Contains);
        }
    }
}
