using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Courses.ReorderSections
{
    /// <summary>Saves the new order of all the course's sections.</summary>
    public sealed class ReorderSectionsHandler
    {
        private readonly CourseAccess _courseAccess;
        private readonly CourseLoader _courseLoader;
        private readonly ICourseRepository _courseRepository;

        public ReorderSectionsHandler(
            CourseAccess courseAccess,
            CourseLoader courseLoader,
            ICourseRepository courseRepository)
        {
            _courseAccess = courseAccess;
            _courseLoader = courseLoader;
            _courseRepository = courseRepository;
        }

        public async Task<Result<IReadOnlyList<CourseSectionResponse>>> HandleAsync(
            Guid groupId,
            Guid teacherId,
            ReorderSectionsRequest request,
            CancellationToken cancellationToken = default)
        {
            var access = await _courseAccess.ForChangingAsync(groupId, teacherId, cancellationToken);

            if (access.IsFailure)
            {
                return Result<IReadOnlyList<CourseSectionResponse>>.Failure(access.Error);
            }

            if (!await _courseRepository.TryReorderSectionsAsync(groupId, request.SectionIds!, cancellationToken))
            {
                return Result<IReadOnlyList<CourseSectionResponse>>.Failure(
                    Error.InvalidField("SectionIds", SectionMessages.SendEveryId));
            }

            return Result<IReadOnlyList<CourseSectionResponse>>.Success(
                await _courseLoader.LoadSectionsAsync(groupId, cancellationToken));
        }
    }
}
