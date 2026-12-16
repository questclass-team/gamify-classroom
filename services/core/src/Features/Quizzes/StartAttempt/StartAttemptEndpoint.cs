using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using QuestClass.Core.Common.Api;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Features.Auth.Shared;
using QuestClass.Core.Features.Auth.Shared.Authorization;

namespace QuestClass.Core.Features.Quizzes.StartAttempt
{
    [Route("api/core/me/quizzes/{activityId:guid}/attempts")]
    [Tags("Quizzes")]
    public sealed class StartAttemptEndpoint : ApiControllerBase
    {
        /// <summary>
        /// Starts the caller's attempt and returns its questions without the correct answers (a student in the group).
        /// While an attempt is running it is returned again with the answers saved so far. The deadline is the time
        /// limit or the quiz's closing time, whichever comes first.
        /// </summary>
        /// <response code="200">The attempt that was already running.</response>
        /// <response code="201">A new attempt.</response>
        /// <response code="401">No valid access token.</response>
        /// <response code="403">The caller is not a student.</response>
        /// <response code="404">There is no such quiz in the caller's groups (a hidden one too).</response>
        /// <response code="409">
        /// The group is archived, or no attempt can start: <c>Quiz.NoQuestions</c>, <c>Quiz.NotOpen</c>,
        /// <c>Quiz.Closed</c> or <c>Quiz.NoAttemptsLeft</c>.
        /// </response>
        [HttpPost]
        [Authorize(Policy = AuthPolicies.Student)]
        [ProducesResponseType(typeof(QuizAttemptSheetResponse), StatusCodes.Status200OK)]
        [ProducesResponseType(typeof(QuizAttemptSheetResponse), StatusCodes.Status201Created)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
        [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
        public async Task<ActionResult<QuizAttemptSheetResponse>> Handle(
            Guid activityId,
            [FromServices] StartAttemptHandler handler,
            CancellationToken cancellationToken)
        {
            var studentId = User.GetUserId();

            if (studentId is null)
            {
                return HandleFailure(Result.Failure(AuthErrors.SessionUserNotFound()));
            }

            var result = await handler.HandleAsync(studentId.Value, activityId, cancellationToken);

            if (result.IsFailure)
            {
                return HandleFailure(result);
            }

            return StatusCode(
                result.Value.IsNew ? StatusCodes.Status201Created : StatusCodes.Status200OK,
                result.Value.Sheet);
        }
    }
}
