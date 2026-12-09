using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>Builds the whole <see cref="CourseResponse"/> as the caller may see it.</summary>
    public sealed class CourseLoader
    {
        private readonly ICourseRepository _courseRepository;

        public CourseLoader(ICourseRepository courseRepository)
        {
            _courseRepository = courseRepository;
        }

        public async Task<CourseResponse> LoadAsync(CourseReader reader, CancellationToken cancellationToken = default)
        {
            var group = reader.Group;
            var details = await _courseRepository.GetDetailsAsync(group.Id, cancellationToken);
            var sections = await _courseRepository.GetSectionsAsync(group.Id, cancellationToken);
            var activities = await _courseRepository.GetActivitiesAsync(group.Id, cancellationToken);
            var announcements = await _courseRepository.GetAnnouncementsAsync(group.Id, cancellationToken);
            var teacherName = await _courseRepository.GetDisplayNameAsync(group.TeacherId, cancellationToken);

            // A student never receives a hidden activity, not even its title.
            var visible = reader.IsOwner ? activities : activities.Where(activity => !activity.Hidden);
            var bySection = visible.ToLookup(activity => activity.SectionId);

            return new CourseResponse(
                group.Id,
                group.Name,
                teacherName,
                details?.About ?? string.Empty,
                details?.Code ?? string.Empty,
                details?.StartsOn,
                details?.EndsOn,
                (details?.Breaks ?? [])
                    .Select(item => new CourseBreakResponse(item.StartsOn, item.EndsOn, item.Label))
                    .ToList(),
                details.ToBannerResponse(),
                sections.Select(section => section.ToResponse(bySection[section.Id])).ToList(),
                announcements.Select(item => item.ToResponse()).ToList(),
                CanEdit: reader.IsOwner && group.ArchivedAt is null);
        }

        /// <summary>The teacher's view of the group's sections with all their activities.</summary>
        public async Task<IReadOnlyList<CourseSectionResponse>> LoadSectionsAsync(
            Guid groupId,
            CancellationToken cancellationToken = default)
        {
            var sections = await _courseRepository.GetSectionsAsync(groupId, cancellationToken);
            var activities = await _courseRepository.GetActivitiesAsync(groupId, cancellationToken);
            var bySection = activities.ToLookup(activity => activity.SectionId);

            return sections.Select(section => section.ToResponse(bySection[section.Id])).ToList();
        }

        /// <summary>The teacher's view of one section with all its activities.</summary>
        public async Task<CourseSectionResponse> LoadSectionAsync(
            CourseSection section,
            CancellationToken cancellationToken = default)
        {
            var activities = await _courseRepository.GetSectionActivitiesAsync(section.Id, cancellationToken);

            return section.ToResponse(activities);
        }
    }
}
