using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using QuestClass.Core.Common.Game;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Game
{
    /// <summary>The client as <c>AddGame</c> registers it, with Game replaced by a stub that keeps the requests.</summary>
    public sealed class HttpGameRewardsTests
    {
        private static readonly GameReward _reward = new(
            Guid.Parse("0f8fad5b-d9cb-469f-a165-70867728950e"),
            Guid.Parse("7c9e6679-7425-40de-944b-e07fc1f90ae7"),
            15,
            "Zadanie: Żółte ćmy",
            "assignment:a:b:15",
            "550e8400-e29b-41d4-a716-446655440000");

        // Random, so the secret scan has no key-like literal to report.
        private readonly string _token = Guid.NewGuid().ToString("N");
        private readonly StubGame _game = new();

        [Fact]
        public async Task TrySendAsync_ShouldPostTheRewardWithTheServiceToken()
        {
            (await Rewards(_token).TrySendAsync(_reward)).ShouldBeTrue();

            var request = _game.Requests.ShouldHaveSingleItem();
            request.Method.ShouldBe(HttpMethod.Post);
            request.Url.ShouldBe(
                "http://game.test:8000/api/game/internal/groups/0f8fad5b-d9cb-469f-a165-70867728950e"
                + "/students/7c9e6679-7425-40de-944b-e07fc1f90ae7/rewards");
            request.Token.ShouldBe(_token);
            request.ContentType.ShouldBe("application/json");
            // Game's server takes a body without a length (chunked) for an empty one.
            request.ContentLength.ShouldBe(Encoding.UTF8.GetByteCount(request.Body));

            var body = JsonDocument.Parse(request.Body).RootElement;
            body.EnumerateObject().Select(property => property.Name)
                .ShouldBe(["points", "reason", "sourceKey", "awardedBy"]);
            body.GetProperty("points").GetInt32().ShouldBe(15);
            body.GetProperty("reason").GetString().ShouldBe("Zadanie: Żółte ćmy");
            body.GetProperty("sourceKey").GetString().ShouldBe("assignment:a:b:15");
            body.GetProperty("awardedBy").GetString().ShouldBe("550e8400-e29b-41d4-a716-446655440000");
        }

        [Theory]
        [InlineData(HttpStatusCode.Created, true)]
        [InlineData(HttpStatusCode.OK, true)]
        [InlineData(HttpStatusCode.BadRequest, false)]
        [InlineData(HttpStatusCode.Unauthorized, false)]
        [InlineData(HttpStatusCode.NotFound, false)]
        [InlineData(HttpStatusCode.Conflict, false)]
        [InlineData(HttpStatusCode.InternalServerError, false)]
        public async Task TrySendAsync_ShouldCountOnlyARecordedReward(HttpStatusCode status, bool recorded)
        {
            _game.Answer = _ => Task.FromResult(new HttpResponseMessage(status));

            (await Rewards(_token).TrySendAsync(_reward)).ShouldBe(recorded);
        }

        [Fact]
        public async Task TrySendAsync_WhenGameIsDown_ShouldReturnFalse()
        {
            _game.Answer = _ => throw new HttpRequestException("Connection refused");

            (await Rewards(_token).TrySendAsync(_reward)).ShouldBeFalse();
        }

        [Fact]
        public async Task TrySendAsync_WhenGameDoesNotAnswerInTime_ShouldReturnFalse()
        {
            // What HttpClient throws after its timeout.
            _game.Answer = _ => throw new TaskCanceledException("Timeout", new TimeoutException());

            (await Rewards(_token).TrySendAsync(_reward)).ShouldBeFalse();
        }

        [Fact]
        public async Task TrySendAsync_WhenTheCallerCancels_ShouldThrow()
        {
            using var cancellation = new CancellationTokenSource();
            await cancellation.CancelAsync();
            _game.Answer = async token =>
            {
                await Task.Delay(Timeout.Infinite, token);
                return new HttpResponseMessage(HttpStatusCode.Created);
            };

            await Should.ThrowAsync<OperationCanceledException>(
                () => Rewards(_token).TrySendAsync(_reward, cancellation.Token));
        }

        [Theory]
        [InlineData("")]
        [InlineData(" ")]
        public async Task TrySendAsync_WithoutAToken_ShouldSendNothing(string token)
        {
            (await Rewards(token).TrySendAsync(_reward)).ShouldBeFalse();

            _game.Requests.ShouldBeEmpty();
        }

        private IGameRewards Rewards(string token)
        {
            var configuration = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["Game:BaseUrl"] = "http://game.test:8000",
                    ["Game:ServiceToken"] = token
                })
                .Build();
            var services = new ServiceCollection()
                .AddSingleton<IConfiguration>(configuration)
                .AddLogging()
                .AddGame();
            services.ConfigureHttpClientDefaults(client => client.ConfigurePrimaryHttpMessageHandler(() => _game));

            return services.BuildServiceProvider().GetRequiredService<IGameRewards>();
        }

        private sealed record SentRequest(
            HttpMethod Method,
            string Url,
            string? Token,
            string? ContentType,
            long? ContentLength,
            string Body);

        private sealed class StubGame : HttpMessageHandler
        {
            public List<SentRequest> Requests { get; } = [];

            public Func<CancellationToken, Task<HttpResponseMessage>> Answer { get; set; } =
                _ => Task.FromResult(new HttpResponseMessage(HttpStatusCode.Created));

            protected override async Task<HttpResponseMessage> SendAsync(
                HttpRequestMessage request,
                CancellationToken cancellationToken)
            {
                Requests.Add(new SentRequest(
                    request.Method,
                    request.RequestUri!.AbsoluteUri,
                    request.Headers.TryGetValues(HttpGameRewards.ServiceTokenHeader, out var values) ? values.Single() : null,
                    request.Content?.Headers.ContentType?.MediaType,
                    request.Content?.Headers.ContentLength, // before the body is read: reading would set it
                    await request.Content!.ReadAsStringAsync(CancellationToken.None)));

                return await Answer(cancellationToken);
            }
        }
    }
}
