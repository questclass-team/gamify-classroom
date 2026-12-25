using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.DeleteFolder
{
    [Route("api/core/me/folders/{folderId:guid}")]
    [Tags("Kokpit")]
    public sealed class DeleteFolderEndpoint : ApiControllerBase
    {
        /// <summary>Deletes a folder of the caller; its groups go back outside every folder.</summary>
        /// <response code="204">The folder is deleted.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        /// <response code="404">The caller has no such folder.</response>
        [HttpDelete]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Handle(
            Guid folderId,
            [FromServices] DeleteFolderHandler handler,
            CancellationToken cancellationToken)
        {
            var caller = User.GetKokpitCaller();

            if (caller is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(caller, folderId, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : NoContent();
        }
    }
}
