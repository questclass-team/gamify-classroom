using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.UpdateFolder
{
    [Route("api/core/me/folders/{folderId:guid}")]
    [Tags("Kokpit")]
    public sealed class UpdateFolderEndpoint : ApiControllerBase
    {
        /// <summary>Renames or recolors a folder of the caller.</summary>
        /// <response code="200">The folder as it is now.</response>
        /// <response code="400">A wrong value or a name the caller already uses; <c>errors</c> names the field.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        /// <response code="404">The caller has no such folder.</response>
        [HttpPatch]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(FolderResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<ActionResult<FolderResponse>> Handle(
            Guid folderId,
            UpdateFolderRequest request,
            [FromServices] UpdateFolderHandler handler,
            CancellationToken cancellationToken)
        {
            var caller = User.GetKokpitCaller();

            if (caller is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(caller, folderId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
