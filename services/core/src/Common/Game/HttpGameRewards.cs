using System.Net;
using System.Net.Mime;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Game
{
    /// <summary>Sends rewards to Game's internal endpoint, authorized with the shared service token.</summary>
    public sealed class HttpGameRewards : IGameRewards
    {
        public const string ServiceTokenHeader = "X-Service-Token";

        /// <summary>The teacher waits for the answer, so a Game that does not respond must not hold the grade for long.</summary>
        public static readonly TimeSpan Timeout = TimeSpan.FromSeconds(5);

        private readonly HttpClient _httpClient;
        private readonly GameOptions _options;
        private readonly ILogger<HttpGameRewards> _logger;

        public HttpGameRewards(HttpClient httpClient, IOptions<GameOptions> options, ILogger<HttpGameRewards> logger)
        {
            _httpClient = httpClient;
            _options = options.Value;
            _logger = logger;
        }

        public async Task<bool> TrySendAsync(GameReward reward, CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(_options.ServiceToken))
            {
                _logger.LogWarning(
                    "Game reward not sent: Game:ServiceToken is not set. SourceKey: {SourceKey}",
                    reward.SourceKey);
                return false;
            }

            var body = new RewardBody(reward.Points, reward.Reason, reward.SourceKey, reward.AwardedBy);

            using var request = new HttpRequestMessage(
                HttpMethod.Post,
                $"/api/game/internal/groups/{reward.GroupId}/students/{reward.StudentId}/rewards")
            {
                // Not JsonContent: it is sent chunked, and Game's server reads a body without Content-Length as empty.
                Content = new StringContent(
                    JsonSerializer.Serialize(body, JsonSerializerOptions.Web),
                    Encoding.UTF8,
                    MediaTypeNames.Application.Json)
            };
            request.Headers.Add(ServiceTokenHeader, _options.ServiceToken);

            try
            {
                using var response = await _httpClient.SendAsync(request, cancellationToken);

                // 201: recorded now; 200: the same reward was recorded before, its answer got lost.
                if (response.StatusCode is HttpStatusCode.Created or HttpStatusCode.OK)
                {
                    _logger.LogInformation(
                        "Game reward sent. SourceKey: {SourceKey}, Points: {Points}",
                        reward.SourceKey,
                        reward.Points);
                    return true;
                }

                // 400, 401 and 409 do not go away by themselves: a wrong token or a broken contract.
                _logger.LogError(
                    "Game refused a reward. StatusCode: {StatusCode}, SourceKey: {SourceKey}, Points: {Points}",
                    (int)response.StatusCode,
                    reward.SourceKey,
                    reward.Points);
                return false;
            }
            catch (Exception exception)
                when (exception is HttpRequestException
                    || (exception is OperationCanceledException && !cancellationToken.IsCancellationRequested))
            {
                _logger.LogWarning(
                    exception,
                    "Game did not answer, the reward will be sent again. SourceKey: {SourceKey}",
                    reward.SourceKey);
                return false;
            }
        }

        private sealed record RewardBody(int Points, string Reason, string SourceKey, string AwardedBy);
    }
}
