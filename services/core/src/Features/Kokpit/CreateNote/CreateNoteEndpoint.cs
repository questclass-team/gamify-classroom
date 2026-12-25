using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Kokpit.Shared;

namespace QuestClass.Core.Features.Kokpit.CreateNote
{
    [Route("api/core/me/notes")]
    [Tags("Kokpit")]
    public sealed class CreateNoteEndpoint : ApiControllerBase
    {
        /// <summary>Writes a note, on its own or in one of the caller's courses.</summary>
        /// <response code="201">The note.</response>
        /// <response code="400">A wrong value; <c>errors</c> names it.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is neither a teacher nor a student.</response>
        /// <response code="409">The caller already has 100 notes.</response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.TeacherOrStudent)]
        [ProducesResponseType(typeof(NoteResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<NoteResponse>> Handle(
            CreateNoteRequest request,
            [FromServices] CreateNoteHandler handler,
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
