using Npgsql;
using Xunit;

namespace Infrastructure.Tests;

/// <summary>
/// Checks the secondary index the agenda relies on (migration AddAppointmentEndsAtIndex, task 1b-18b).
/// The measurements behind it are in docs/decisiones.md; they are not repeated here because they depend
/// on the machine and need hundreds of thousands of rows.
/// </summary>
public class AppointmentIndexTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task TheMigrations_CreateAnIndexOnTheEndOfTheAppointments()
    {
        await using var connection = new NpgsqlConnection(fixture.ConnectionString);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(
            "SELECT indexdef FROM pg_indexes WHERE tablename = 'appointments' AND indexname = 'ix_appointments_ends_at'",
            connection);

        var definition = await command.ExecuteScalarAsync() as string;

        Assert.NotNull(definition);
        Assert.EndsWith("USING btree (ends_at)", definition, StringComparison.Ordinal);
    }
}
