using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.ListNotes
{
    [Route("api/core/me/notes")]
    [Tags("Kokpit")]
    public sealed class ListNotesEndpoint : ApiControllerBase
    {
        /// <summary>The caller's own notes, in the order they were made.</summary>
        /// <response code="200">The notes.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(IReadOnlyList<NoteResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<IReadOnlyList<NoteResponse>>> Handle(
            [FromServices] ListNotesHandler handler,
            CancellationToken cancellationToken)
        {
            var caller = User.GetKokpitCaller();

            if (caller is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(caller, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
