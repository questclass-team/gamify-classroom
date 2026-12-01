using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;
using QuestClass.Core.Features.Groups.Shared;

namespace QuestClass.Core.Features.Groups.List
{
    [Route("api/core/groups")]
    [Tags("Groups")]
    public sealed class ListGroupsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Active groups of the calling teacher with their number of students, in Polish alphabetical order (teacher
        /// only). With <c>?archived=true</c> only the archived groups instead.
        /// </summary>
        /// <param name="archived">True lists only the archived groups; by default only the active ones.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The teacher's groups (empty when there are none).</response>
        /// <response code="400"><c>archived</c> is not <c>true</c> or <c>false</c>.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(IReadOnlyList<GroupSummaryResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<IReadOnlyList<GroupSummaryResponse>>> Handle(
            [FromServices] ListGroupsHandler handler,
            CancellationToken cancellationToken,
            [FromQuery] bool archived = false)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(teacherId.Value, archived, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
