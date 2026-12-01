using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Groups.Shared;

namespace QuestClass.Core.Features.Groups.Archive
{
    [Route("api/core/groups/{groupId:guid}/archive")]
    [Tags("Groups")]
    public sealed class ArchiveGroupEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Archives one of the calling teacher's groups (teacher only). The group disappears from
        /// <c>GET /api/core/groups</c> (it is listed with <c>?archived=true</c>) but can still be read with its students
        /// and roster; its name and students can no longer be changed. There is no way back. Archiving again returns
        /// the group unchanged, with the first archive time.
        /// </summary>
        /// <response code="200">The archived group with its students, like <c>GET /api/core/groups/{groupId}</c>.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group does not exist or belongs to another teacher.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(GroupDetailResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<GroupDetailResponse>> Handle(
            Guid groupId,
            [FromServices] ArchiveGroupHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
