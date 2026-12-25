using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.RemoveGroupFromFolder
{
    [Route("api/core/me/folders/{folderId:guid}/groups/{groupId:guid}")]
    [Tags("Kokpit")]
    public sealed class RemoveGroupFromFolderEndpoint : ApiControllerBase
    {
        /// <summary>Takes a group out of a folder.</summary>
        /// <response code="204">The group is in no folder now.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        /// <response code="404">The caller has no such folder, or the group is not in it.</response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid folderId,
            Guid groupId,
            [FromServices] RemoveGroupFromFolderHandler handler,
            CancellationToken cancellationToken)
        {
            var caller = User.GetKokpitCaller();

            if (caller is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(caller, folderId, groupId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : NoContent();
        }
    }
}
