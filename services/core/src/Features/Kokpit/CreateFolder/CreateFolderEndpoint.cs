using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.CreateFolder
{
    [Route("api/core/me/folders")]
    [Tags("Kokpit")]
    public sealed class CreateFolderEndpoint : ApiControllerBase
    {
        /// <summary>Makes a folder, with some of the caller's groups in it.</summary>
        /// <response code="201">The folder.</response>
        /// <response code="400">A wrong value or a name the caller already uses; <c>errors</c> names the field.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        /// <response code="404">A group is not the caller's.</response>
        /// <response code="409">The caller already has 20 folders.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(FolderResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<FolderResponse>> Handle(
            CreateFolderRequest request,
            [FromServices] CreateFolderHandler handler,
            CancellationToken cancellationToken)
        {
            var caller = User.GetKokpitCaller();

            if (caller is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(caller, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : StatusCode(StatusCodes.Status201Created, result.Value);
        }
    }
}
