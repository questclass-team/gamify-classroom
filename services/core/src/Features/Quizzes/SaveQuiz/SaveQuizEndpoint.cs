using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Quizzes.SaveQuiz
{
    [Route("api/core/groups/{groupId:guid}/course/activities/{activityId:guid}/quiz")]
    [Tags("Quizzes")]
    public sealed class SaveQuizEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Saves the quiz's settings and questions (the group's teacher only). The settings are sent whole;
        /// <c>questions</c> replaces them all, and left out it keeps them. Once the quiz has an attempt the questions
        /// are locked, the settings are not.
        /// </summary>
        /// <response code="200">The activity and the quiz as saved.</response>
        /// <response code="400">
        /// Invalid settings or questions (<c>errors.ClosesAt</c>, <c>errors["Questions[0].Options"]</c> …).
        /// </response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a teacher.</response>
        /// <response code="404">The group is not the caller's, or there is no such quiz in its course.</response>
        /// <response code="409">
        /// The group is archived, or questions were sent and the quiz already has an attempt (<c>Quiz.HasAttempts</c>).
        /// </response>
        [HttpPut]
        [Authorize(Policy = AuthPolicies.Teacher)]
        [ProducesResponseType(typeof(QuizSavedResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<QuizSavedResponse>> Handle(
            Guid groupId,
            Guid activityId,
            SaveQuizRequest request,
            [FromServices] SaveQuizHandler handler,
            CancellationToken cancellationToken)
        {
            var teacherId = User.GetUserId();

            if (teacherId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(groupId, teacherId.Value, activityId, request, cancellationToken);

            return result.IsFailure ? HandleFailure(result) : Ok(result.Value);
        }
    }
}
