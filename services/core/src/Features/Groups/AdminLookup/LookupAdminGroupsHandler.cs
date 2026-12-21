using QuestClass.Core.Common.Results;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.AdminLookup
{
    /// <summary>
    /// Names groups for the administrator: the game reports its most active groups by id only, and the administrator
    /// cannot read teachers' groups through /api/core/groups.
    /// </summary>
    public sealed class LookupAdminGroupsHandler
    {
        private readonly IGroupRepository _groupRepository;

        public LookupAdminGroupsHandler(IGroupRepository groupRepository)
        {
            _groupRepository = groupRepository;
        }

        /// <remarks>
        /// <see cref="LookupAdminGroupsValidator"/> has already checked how many ids there are. An id that is not a
        /// UUID cannot name a group, so it is left out like an unknown one.
        /// </remarks>
        public async Task<Result<IReadOnlyList<AdminGroupResponse>>> HandleAsync(
            LookupAdminGroupsRequest request,
            CancellationToken cancellationToken = default)
        {
            var ids = LookupAdminGroupsRequest.SplitIds(request.Ids)
                .Select(id => Guid.TryParse(id, out var groupId) ? groupId : (Guid?)null)
                .OfType<Guid>()
                .Distinct()
                .ToList();

            var groups = ids.Count == 0
                ? []
                : await _groupRepository.GetForAdminAsync(ids, cancellationToken);
            var byId = groups.ToDictionary(row => row.Group.Id);

            // In the order the ids were asked for.
            IReadOnlyList<AdminGroupResponse> response = ids
                .Where(byId.ContainsKey)
                .Select(id => byId[id])
                .Select(row => new AdminGroupResponse(
                    row.Group.Id,
                    row.Group.Name,
                    row.TeacherName,
                    row.StudentCount,
                    row.Group.ArchivedAt))
                .ToList();

            return Result<IReadOnlyList<AdminGroupResponse>>.Success(response);
        }
    }
}
