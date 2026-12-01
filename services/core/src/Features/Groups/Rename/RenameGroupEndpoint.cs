using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Groups.Shared;

namespace QuestClass.Core.Features.Groups.Rename
{
    [Route("api/core/groups/{groupId:guid}")]
    [Tags("Groups")]
    public sealed class RenameGroupEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Renames one of the calling teacher's groups (teacher only). The name follows the same rules as when the
        /// group is created. An archived group cannot be renamed.
        /// </summary>
        /// <response code="200">The renamed group with its students, like <c>GET /api/core/groups/{groupId}</c>.</response>
        /// <response code="400">The name is empty or longer than 100 characters after trimming.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group does not exist or belongs to another teacher.</response>
        /// <response code="409">The group is archived.</response>
        [HttpPatch]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(GroupDetailResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<GroupDetailResponse>> Handle(
            Guid groupId,
            RenameGroupRequest request,
            [FromServices] RenameGroupHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
