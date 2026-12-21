using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;
using NSubstitute;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.SystemMessages.Publish;
using QuestClass.Core.Features.SystemMessages.Shared;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.SystemMessages
{
    public sealed class PublishSystemMessageHandlerTests
    {
        private readonly ISystemMessageRepository _messages = Substitute.For<ISystemMessageRepository>();
        private readonly IUserRepository _users = Substitute.For<IUserRepository>();
        private readonly FakeTimeProvider _timeProvider = new(new DateTimeOffset(2026, 12, 21, 10, 0, 0, TimeSpan.Zero));
        private readonly PublishSystemMessageHandler _handler;
        private readonly User _admin = new()
        {
            Login = "admin",
            FirstName = "Anna",
            LastName = "Administratorka",
            Role = Role.Admin,
            CreatedAt = DateTimeOffset.UtcNow
        };

        public PublishSystemMessageHandlerTests()
        {
            _handler = new PublishSystemMessageHandler(
                _messages,
                _users,
                _timeProvider,
                NullLogger<PublishSystemMessageHandler>.Instance);
            _users.GetByIdAsync(_admin.Id, Arg.Any<CancellationToken>()).Returns(_admin);
        }

        [Fact]
        public async Task HandleAsync_ShouldPublishTheTrimmedTextAndRecordIt()
        {
            var now = _timeProvider.GetUtcNow();
            var expiresAt = new DateTimeOffset(2026, 12, 22, 9, 0, 0, TimeSpan.FromHours(1));
            SystemMessage? published = null;
            AuditEvent? recorded = null;
            await _messages.PublishAsync(
                Arg.Do<SystemMessage>(message => published = message),
                Arg.Do<AuditEvent>(auditEvent => recorded = auditEvent),
                Arg.Any<CancellationToken>());

            var result = await _handler.HandleAsync(
                _admin.Id,
                new PublishSystemMessageRequest("  Przerwa techniczna  ", "warning", expiresAt));

            result.Value.ShouldBe(new SystemMessageResponse(
                "Przerwa techniczna",
                "warning",
                expiresAt,
                now,
                "Anna Administratorka"));
            published.ShouldNotBeNull();
            published.ExpiresAt.Offset.ShouldBe(TimeSpan.Zero);
            published.UpdatedById.ShouldBe(_admin.Id);
            recorded.ShouldNotBeNull();
            recorded.Type.ShouldBe(AuditEventTypes.SystemMessageChanged);
            recorded.ActorId.ShouldBe(_admin.Id);
            recorded.TargetType.ShouldBe(AuditTargetTypes.SystemMessage);
            recorded.Details.ShouldBe(
                """{"action":"published","text":"Przerwa techniczna","level":"warning","expiresAt":"2026-12-22T08:00:00+00:00"}""");
        }

        [Fact]
        public async Task HandleAsync_WhenItExpiresExactlyThirtyDaysAhead_ShouldPublishIt()
        {
            var result = await PublishAsync(_timeProvider.GetUtcNow().AddDays(30));

            result.IsSuccess.ShouldBeTrue();
        }

        [Fact]
        public async Task HandleAsync_WhenItExpiresMoreThanThirtyDaysAhead_ShouldFailOnExpiresAt()
        {
            var result = await PublishAsync(_timeProvider.GetUtcNow().AddDays(30).AddSeconds(1));

            result.Error.Type.ShouldBe(ErrorType.Validation);
            result.Error.Field.ShouldBe("ExpiresAt");
            result.Error.Message.ShouldBe("ExpiresAt must be at most 30 days from now.");
            await _messages.DidNotReceiveWithAnyArgs().PublishAsync(default!, default!);
        }

        [Theory]
        [InlineData(0)]
        [InlineData(-60)]
        public async Task HandleAsync_WhenItDoesNotExpireInTheFuture_ShouldFailOnExpiresAt(int secondsFromNow)
        {
            var result = await PublishAsync(_timeProvider.GetUtcNow().AddSeconds(secondsFromNow));

            result.Error.Field.ShouldBe("ExpiresAt");
            result.Error.Message.ShouldBe("ExpiresAt must be in the future.");
            await _messages.DidNotReceiveWithAnyArgs().PublishAsync(default!, default!);
        }

        [Fact]
        public async Task HandleAsync_WhenTheAdminAccountNoLongerExists_ShouldReturnUnauthorized()
        {
            var result = await _handler.HandleAsync(
                Guid.CreateVersion7(),
                new PublishSystemMessageRequest("Tekst", "info", _timeProvider.GetUtcNow().AddDays(1)));

            result.Error.Code.ShouldBe("Auth.SessionUserNotFound");
            await _messages.DidNotReceiveWithAnyArgs().PublishAsync(default!, default!);
        }

        private Task<Result<SystemMessageResponse>> PublishAsync(DateTimeOffset expiresAt)
        {
            return _handler.HandleAsync(_admin.Id, new PublishSystemMessageRequest("Tekst", "info", expiresAt));
        }
    }
}
