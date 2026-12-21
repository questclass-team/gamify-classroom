using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Groups.AdminLookup
{
    [Route("api/core/admin/groups")]
    [Tags("Groups")]
    public sealed class LookupAdminGroupsEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Names, teachers and sizes of the groups with these ids (admin only), for the most active groups the game
        /// reports. Unknown ids are left out; the rest come in the order they were asked for.
        /// </summary>
        /// <param name="request">The ids, separated by commas.</param>
        /// <param name="handler">The handler.</param>
        /// <param name="cancellationToken">Cancels the request.</param>
        /// <response code="200">The groups that exist.</response>
        /// <response code="400">No ids, or more than 50.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not an admin.</response>
        [HttpGet]
        [Authorize(Policy = AuthPolicies.Admin)]
        [ProducesResponseType(typeof(IReadOnlyList<AdminGroupResponse>), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        public async Task<ActionResult<IReadOnlyList<AdminGroupResponse>>> Handle(
            [FromQuery] LookupAdminGroupsRequest request,
            [FromServices] LookupAdminGroupsHandler handler,
            CancellationToken cancellationToken)
        {
            var result = await handler.HandleAsync(request, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return Ok(result.Value);
        }
    }
}
